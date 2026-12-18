from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import gzip,subprocess
def fetch(pair):
 n,e=pair
 name=f'N{n}E{e:03}.hgt.gz'
 fn=Path(name)
 url=f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N{n}/{name}'
 try:
  if not fn.exists():
   subprocess.run(['curl','-fsSL','--retry','2',url,'-o',fn],check=True)
  ndata=len(gzip.open(fn).read())
  assert ndata==3601**2*2
  print(fn,'OK',flush=True)
 except Exception as e:
  print(fn,e,flush=True)
with ThreadPoolExecutor(max_workers=5) as pool:
 list(pool.map(fetch,[(n,e) for n in (48,49,47,50,46) for e in (37,38,39,36,40)]))
