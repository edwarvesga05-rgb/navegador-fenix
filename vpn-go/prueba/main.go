// Servidor WireGuard de mentira, solo para las pruebas automáticas.
package main

import (
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"os"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"
	"golang.zx2c4.com/wireguard/tun/netstack"
)

func main() {
	a, _ := ecdh.X25519().GenerateKey(rand.Reader)
	b, _ := ecdh.X25519().GenerateKey(rand.Reader)
	b64 := base64.StdEncoding.EncodeToString
	ip := netip.MustParseAddr("10.9.0.1")
	tun, tn, err := netstack.CreateNetTUN([]netip.Addr{ip}, nil, 1420)
	if err != nil {
		panic(err)
	}
	d := device.NewDevice(tun, conn.NewDefaultBind(), device.NewLogger(device.LogLevelSilent, ""))
	if err := d.IpcSet(fmt.Sprintf("private_key=%s\nlisten_port=51999\npublic_key=%s\nallowed_ip=10.9.0.2/32\n", hex.EncodeToString(a.Bytes()), hex.EncodeToString(b.PublicKey().Bytes()))); err != nil {
		panic(err)
	}
	d.Up()
	u, err := tn.ListenUDP(&net.UDPAddr{Port: 53})
	if err != nil {
		panic(err)
	}
	go func() { // DNS: cualquier nombre A apunta a 10.9.0.1
		p := make([]byte, 1500)
		for {
			n, from, err := u.ReadFrom(p)
			if err != nil {
				return
			}
			q := p[:n]
			i := 12
			for i < n && q[i] != 0 {
				i += int(q[i]) + 1
			}
			i += 5
			r := append([]byte{q[0], q[1], 0x81, 0x80, 0, 1, 0, 0, 0, 0, 0, 0}, q[12:i]...)
			if q[i-3] == 1 {
				r[7] = 1
				r = append(r, 0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 10, 9, 0, 1)
			}
			u.WriteTo(r, from)
		}
	}()
	l, err := tn.ListenTCP(&net.TCPAddr{Port: 80})
	if err != nil {
		panic(err)
	}
	fmt.Printf("[Interface]\nPrivateKey = %s\nAddress = 10.9.0.2/32\nDNS = 10.9.0.1\n\n[Peer]\nPublicKey = %s\nEndpoint = 127.0.0.1:51999\nAllowedIPs = 0.0.0.0/0, ::/0\nPersistentKeepalive = 25\n#FIN\n", b64(b.Bytes()), b64(a.PublicKey().Bytes()))
	go http.Serve(l, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h, _, _ := net.SplitHostPort(r.RemoteAddr)
		fmt.Fprintf(w, "ip=%s\nloc=WG\nhost=%s\n", h, r.Host)
	}))
	os.Stdin.Read(make([]byte, 1))
}
