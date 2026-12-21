# Tercera tanda: sitios que no se usaron antes (los primeros 840 de cada grupo ya se usaron), sobre todo latinos.
# Elige sitios populares del ranking Tranco (tranco-list.eu): mitad globales, mitad hispanos.
import urllib.request,io,zipfile,re
z=zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://tranco-list.eu/top-1m.csv.zip',timeout=120).read()))
f=[l.split(',')[1].strip() for l in z.read(z.namelist()[0]).decode().splitlines()]
malo=re.compile(r'porn|xxx|sex|xvideo|xnxx|hentai|cam|bet|casino|escort|adult|akamai|cdn|cloudfront|dns|doubleclick|analytics|googleapis|gstatic|aws|azure|fbcdn|apple-|windowsupdate|microsoftonline|\.gov|\.mil|static|ads?\.|api',re.I)
hisp=re.compile(r'\.(com\.co|co|com\.mx|mx|es|com\.ar|cl|com\.pe|pe|com\.ec|com\.ve|uy|com\.do|com\.gt|cr)$')
no_co=re.compile(r'(^|\.)(t|g|goo)\.co$')
f=[d for d in f if not malo.search(d)]
g=[d for d in f[:6000] if not hisp.search(d)][840:1440]
h=[d for d in f[:400000] if hisp.search(d) and not no_co.search(d) and (not d.endswith('.co') or d.endswith('.com.co') or len(d)>7)]
# reparte entre países
from collections import defaultdict
por=defaultdict(list)
for d in h: por[d.rsplit('.',1)[-1]].append(d)
s=[]; i=0
while len(s)<3000 and i<2000:
  for k in por:
    if i<len(por[k]): s.append(por[k][i])
  i+=1
t=s[840:2640]; r=[]
for k in range(len(t)):
  r.append(t[k])
  if k%3==2 and g: r.append(g.pop(0))
r+=g
extra=[l.strip() for l in open('ia/colombia.txt') if l.strip()]
r=[d for d in dict.fromkeys(extra+r)]
open('ia/sitios.txt','w').write('\n'.join(r)+'\n');print(len(r),r[:12])
