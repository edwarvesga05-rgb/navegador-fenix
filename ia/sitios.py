# Segunda tanda: sitios distintos a los del entrenamiento, solo para examinar el modelo.
# Elige sitios populares del ranking Tranco (tranco-list.eu): mitad globales, mitad hispanos.
import urllib.request,io,zipfile,re
z=zipfile.ZipFile(io.BytesIO(urllib.request.urlopen('https://tranco-list.eu/top-1m.csv.zip',timeout=120).read()))
f=[l.split(',')[1].strip() for l in z.read(z.namelist()[0]).decode().splitlines()]
malo=re.compile(r'porn|xxx|sex|xvideo|xnxx|hentai|cam|bet|casino|escort|adult|akamai|cdn|cloudfront|dns|doubleclick|analytics|googleapis|gstatic|aws|azure|fbcdn|apple-|windowsupdate|microsoftonline|\.gov|\.mil|static|ads?\.|api',re.I)
hisp=re.compile(r'\.(com\.co|co|com\.mx|mx|es|com\.ar|cl|com\.pe|pe|com\.ec|com\.ve|uy|com\.do|com\.gt|cr)$')
no_co=re.compile(r'(^|\.)(t|g|goo)\.co$')
f=[d for d in f if not malo.search(d)]
g=[d for d in f[:4000] if not hisp.search(d)][600:840]
h=[d for d in f[:400000] if hisp.search(d) and not no_co.search(d) and (not d.endswith('.co') or d.endswith('.com.co') or len(d)>7)]
# reparte entre países
from collections import defaultdict
por=defaultdict(list)
for d in h: por[d.rsplit('.',1)[-1]].append(d)
s=[]; i=0
while len(s)<840 and i<600:
  for k in por:
    if i<len(por[k]): s.append(por[k][i])
  i+=1
r=[x for p in zip(g,s[600:840]) for x in p]
open('ia/sitios.txt','w').write('\n'.join(r)+'\n');print(len(r),r[:12])
