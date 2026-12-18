import os, json, math, gzip,numpy as np
from collections import defaultdict, Counter
places,roads=json.load(open('roads.json'))
rmap={r[0]:r for r in roads}
nodes=defaultdict(set)
for id,t,s,ref,pts in roads:
 for n,*_ in pts:nodes[n].add(id)
grid=np.frombuffer(gzip.open('tile.hgt.gz').read(),dtype='>i2').reshape((3601,3601)).astype(float)
def elev(x,y,sigma=26):
 u=(x-37)*3600; v=(49-y)*3600
 i,j=int(u),int(v)
 w=np.exp(-0.5*(((np.arange(i-4,i+5)-u)*20.5/sigma)**2+(((np.arange(j-4,j+5)-v)*30.9/sigma)**2)[:,None]))
 return float((w*grid[j-4:j+5,i-4:i+5]).sum()/w.sum())
def dist(a,b):return math.hypot((a[1]-b[1])*73700,(a[2]-b[2])*111200)
def length(pts):return sum(dist(a,b) for a,b in zip(pts,pts[1:]))
def where(p):
 n,x,y=p
 d,i=min((dist(p,(None,a,b)),i) for i,(a,b,_) in enumerate(places))
 return str(places[i][2])+' '+str(int(d))
def describe(id):
 _,t,s,ref,p=rmap[id]
 print(id,t,s,ref,len(p),int(length(p)),where(p[0]),where(p[-1]))
 print([(i,int(length(p[:i+1])),[(x,rmap[x][1],rmap[x][2]) for x in nodes[n]-{id}]) for i,(n,*_) in enumerate(p) if len(nodes[n])>1])
if __name__=='__main__':
 import sys
 if len(sys.argv)>1:
  for i in sys.argv[1:]:describe(int(i))
 else:
  top=[]
  for id,t,s,ref,p in roads:
   if t in ['residential','track'] or not all(37.1<x<37.95 and 48.1<y<48.95 for _,x,y in p):continue
   L=length(p)
   if L<2200:continue
   b=sum(len(nodes[n])>1 for n,*_ in p[1:-1])
   if not 3<=b<=25:continue
   e=[elev(x,y) for n,x,y in p]
   r=max(e)-min(e)
   k=L/max(1,dist(p[0],p[-1]))
   score=(1+min(2,k-1)*2)*max(0.1,1-abs(L-6300)/11000)*r*min(1,b/5)
   top.append((score,id,t,s,ref,len(p),int(L),round(k,2),b,int(r),where(p[0]),where(p[-1])))
  for a in sorted(top,reverse=True)[:30]:print(int(a[0]),*a[1:])
