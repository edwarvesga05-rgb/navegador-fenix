// fenix-vpn: cliente WireGuard en espacio de usuario (sin permisos de administrador).
// Recibe la configuración por stdin (una línea JSON), abre un SOCKS5 en 127.0.0.1
// y lleva todo el tráfico, incluido el DNS, por el túnel. Se cierra cuando el
// navegador cierra stdin, para no quedar huérfano.
package main

import (
	"bufio"
	"context"
	"crypto/tls"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"

	"golang.org/x/net/proxy"
	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"
)

type peer struct {
	PublicKey, PresharedKey, Endpoint string
	AllowedIPs                        []string
	Keepalive                         int
}
type config struct {
	Modo                     string // "wireguard", "socks5", "http" o "https"
	PrivateKey               string
	Addresses                []string
	DNS                      []string
	MTU                      int
	Peers                    []peer
	Servidor, Usuario, Clave string
}
type dialer func(ctx context.Context, network, addr string) (net.Conn, error)

func fatal(err error) {
	fmt.Println("ERROR " + err.Error())
	os.Exit(1)
}
func key(s string) (string, error) {
	b, err := base64.StdEncoding.DecodeString(s)
	if err != nil || len(b) != 32 {
		return "", errors.New("clave WireGuard no válida")
	}
	return hex.EncodeToString(b), nil
}

func wireguard(c config) (dialer, error) {
	var addrs, dns []netip.Addr
	for _, a := range c.Addresses {
		ip, err := netip.ParseAddr(strings.Split(a, "/")[0])
		if err != nil {
			return nil, err
		}
		addrs = append(addrs, ip)
	}
	for _, d := range c.DNS {
		if ip, err := netip.ParseAddr(d); err == nil {
			dns = append(dns, ip)
		}
	}
	if len(dns) == 0 {
		return nil, errors.New("falta un servidor DNS numérico")
	}
	if c.MTU == 0 {
		c.MTU = 1420
	}
	tun, tnet, err := netstack.CreateNetTUN(addrs, dns, c.MTU)
	if err != nil {
		return nil, err
	}
	pk, err := key(c.PrivateKey)
	if err != nil {
		return nil, err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "private_key=%s\n", pk)
	for _, p := range c.Peers {
		pub, err := key(p.PublicKey)
		if err != nil {
			return nil, err
		}
		ep, err := net.ResolveUDPAddr("udp", p.Endpoint)
		if err != nil {
			return nil, err
		}
		fmt.Fprintf(&b, "public_key=%s\nendpoint=%s\n", pub, ep)
		if p.PresharedKey != "" {
			psk, err := key(p.PresharedKey)
			if err != nil {
				return nil, err
			}
			fmt.Fprintf(&b, "preshared_key=%s\n", psk)
		}
		if p.Keepalive > 0 {
			fmt.Fprintf(&b, "persistent_keepalive_interval=%d\n", p.Keepalive)
		}
		for _, a := range p.AllowedIPs {
			if !strings.Contains(a, "/") {
				if strings.Contains(a, ":") {
					a += "/128"
				} else {
					a += "/32"
				}
			}
			fmt.Fprintf(&b, "allowed_ip=%s\n", a)
		}
	}
	dev := device.NewDevice(tun, conn.NewDefaultBind(), device.NewLogger(device.LogLevelSilent, ""))
	if err := dev.IpcSet(b.String()); err != nil {
		return nil, err
	}
	if err := dev.Up(); err != nil {
		return nil, err
	}
	return tnet.DialContext, nil
}

func socks5(c config) (dialer, error) {
	var auth *proxy.Auth
	if c.Usuario != "" {
		auth = &proxy.Auth{User: c.Usuario, Password: c.Clave}
	}
	d, err := proxy.SOCKS5("tcp", c.Servidor, auth, &net.Dialer{Timeout: 15 * time.Second})
	if err != nil {
		return nil, err
	}
	return d.(proxy.ContextDialer).DialContext, nil
}

// Avisa al navegador del motivo por el que el servidor rechazó una conexión.
func rechazo(m string) error {
	fmt.Println("RECHAZO " + m)
	return errors.New(m)
}

// Túnel CONNECT por un proxy HTTP o HTTPS (de tu FENIX VPN de Windows).
func proxyHTTP(c config) dialer {
	host, _, _ := net.SplitHostPort(c.Servidor)
	return func(ctx context.Context, _, destino string) (net.Conn, error) {
		cn, err := (&net.Dialer{Timeout: 15 * time.Second, KeepAlive: 30 * time.Second}).DialContext(ctx, "tcp", c.Servidor)
		if err != nil {
			return nil, rechazo("No se pudo conectar con el servidor. Revisa la dirección y el puerto.")
		}
		if c.Modo == "https" {
			cn = tls.Client(cn, &tls.Config{ServerName: host})
		}
		cn.SetDeadline(time.Now().Add(20 * time.Second))
		pedido := "CONNECT " + destino + " HTTP/1.1\r\nHost: " + destino + "\r\n"
		if c.Usuario != "" {
			pedido += "Proxy-Authorization: Basic " + base64.StdEncoding.EncodeToString([]byte(c.Usuario+":"+c.Clave)) + "\r\n"
		}
		if _, err := cn.Write([]byte(pedido + "\r\n")); err != nil {
			cn.Close()
			return nil, err
		}
		br := bufio.NewReader(cn)
		resp, err := http.ReadResponse(br, &http.Request{Method: "CONNECT"})
		if err != nil {
			cn.Close()
			return nil, err
		}
		if resp.StatusCode != 200 {
			cn.Close()
			switch resp.StatusCode {
			case 407:
				return nil, rechazo("El servidor rechazó el usuario o la contraseña.")
			case 402:
				return nil, rechazo("Tu cuenta no tiene saldo de tráfico.")
			case 502, 503, 504:
				return nil, rechazo("No hay IPs disponibles en ese país ahora mismo. Prueba con otro.")
			}
			return nil, rechazo(fmt.Sprintf("El servidor rechazó la conexión (código %d).", resp.StatusCode))
		}
		cn.SetDeadline(time.Time{})
		return &conBuffer{cn, br}, nil
	}
}

// Conserva lo que ya llegó junto a la respuesta del proxy.
type conBuffer struct {
	net.Conn
	r *bufio.Reader
}

func (c *conBuffer) Read(b []byte) (int, error) { return c.r.Read(b) }

func serve(cl net.Conn, dial dialer) {
	defer cl.Close()
	cl.SetDeadline(time.Now().Add(30 * time.Second))
	h := make([]byte, 260)
	if _, err := io.ReadFull(cl, h[:2]); err != nil || h[0] != 5 {
		return
	}
	if _, err := io.ReadFull(cl, h[:int(h[1])]); err != nil {
		return
	}
	cl.Write([]byte{5, 0})
	if _, err := io.ReadFull(cl, h[:4]); err != nil {
		return
	}
	if h[1] != 1 { // solo CONNECT
		cl.Write([]byte{5, 7, 0, 1, 0, 0, 0, 0, 0, 0})
		return
	}
	var host string
	switch h[3] {
	case 1, 4:
		n := 4
		if h[3] == 4 {
			n = 16
		}
		if _, err := io.ReadFull(cl, h[:n]); err != nil {
			return
		}
		host = net.IP(h[:n]).String()
	case 3:
		if _, err := io.ReadFull(cl, h[:1]); err != nil {
			return
		}
		n := int(h[0])
		if _, err := io.ReadFull(cl, h[:n]); err != nil {
			return
		}
		host = string(h[:n])
	default:
		return
	}
	if _, err := io.ReadFull(cl, h[:2]); err != nil {
		return
	}
	port := strconv.Itoa(int(binary.BigEndian.Uint16(h[:2])))
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	up, err := dial(ctx, "tcp", net.JoinHostPort(host, port))
	if err != nil {
		cl.Write([]byte{5, 4, 0, 1, 0, 0, 0, 0, 0, 0})
		return
	}
	defer up.Close()
	cl.Write([]byte{5, 0, 0, 1, 0, 0, 0, 0, 0, 0})
	cl.SetDeadline(time.Time{})
	done := make(chan struct{})
	go func() {
		io.Copy(up, cl)
		if w, ok := up.(interface{ CloseWrite() error }); ok {
			w.CloseWrite()
		}
		close(done)
	}()
	io.Copy(cl, up)
	cl.Close()
	<-done
}

func main() {
	in := bufio.NewReader(os.Stdin)
	line, err := in.ReadBytes('\n')
	if err != nil {
		fatal(errors.New("no llegó la configuración"))
	}
	var c config
	if err := json.Unmarshal(line, &c); err != nil {
		fatal(errors.New("configuración no válida"))
	}
	var d dialer
	switch c.Modo {
	case "socks5":
		d, err = socks5(c)
	case "http", "https":
		d = proxyHTTP(c)
	default:
		d, err = wireguard(c)
	}
	if err != nil {
		fatal(err)
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fatal(err)
	}
	fmt.Printf("LISTO %d\n", l.Addr().(*net.TCPAddr).Port)
	go func() { io.Copy(io.Discard, in); os.Exit(0) }()
	for {
		cl, err := l.Accept()
		if err != nil {
			fatal(err)
		}
		go serve(cl, d)
	}
}
