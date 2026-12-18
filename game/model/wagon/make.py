"""Briz 04, an original period estate car. Python 3 + NumPy + SciPy.
Run python make.py from this directory. No source images needed."""
import json, struct, random
import numpy as np
from math import *
from scipy.interpolate import PchipInterpolator
from collections import defaultdict
from functools import lru_cache

X,Y,Z=np.eye(3)
def V(*a):return np.array(a,float)
def unit(v):return v/max(1e-12,np.linalg.norm(v))
@lru_cache(None)
def srgb(code):
    x=V(*bytes.fromhex(code))/255
    return np.where(x>.04045,((x+.055)/1.055)**2.4,x/12.92)
def C(v):
    if isinstance(v,str):return srgb(v)
    return np.asarray(v,float)
materials=[]
def material(name,colour="ffffff",metal=0,rough=.55,emission=None,opacity=1.):
    p={'baseColorFactor':[*C(colour),opacity],'metallicFactor':metal,'roughnessFactor':rough}
    m={'name':name,'pbrMetallicRoughness':p,'doubleSided':True}
    if emission:m['emissiveFactor']=list(C(emission))
    if opacity<1:m['alphaMode']='BLEND'
    materials.append(m)
    return len(materials)-1
P=material('Paint','4d7383',.36,.255)
D=material('Moulding',rough=.618)
M=material('Brightwork',metal=.79,rough=.295)
G=material('Glass',metal=.156,rough=.155,opacity=.533)
L=material('Beam',metal=.37,rough=.14,emission='b3a68a')
A=material('Signal',metal=.17,rough=.166,emission='532101')
T=material('Tail',metal=.26,rough=.195,emission='610008')
B=material('Brake',metal=.19,rough=.172,emission='ef0d04')
R=material('Tyre',metal=.025,rough=.81)
black='0c0d0e';rubber='1c1c1e';trim='252729';zinc='aaa9a1';inox='dbdcda'
parts=defaultdict(lambda:defaultdict(lambda:[[],[],[]]))
origin={'Briz':V(0,0,0)}
group='Briz'
def mesh(m,p,f,c):
    v,t,j=parts[group][m]
    p=np.asarray(p)-origin[group]
    t.extend(np.asarray(f)+len(v))
    v.extend(p)
    j.extend(np.broadcast_to(C(c),p.shape))
def surf(m,rows,c=1,closed=False):
    a=np.asarray(rows)
    h,w,_=a.shape
    f=[]
    for i in range(h-1):
        for j in range(w if closed else w-1):
            u=i*w+j;v=i*w+(j+1)%w
            f.extend([[u,v,v+w],[u,v+w,u+w]])
    mesh(m,a.reshape((-1,3)),f,np.broadcast_to(C(c),a.shape).reshape(-1,3))
def cap(m,p,c=1):
    mesh(m,p,[(0,i,i+1) for i in range(1,len(p)-1)],c)
def rect(a,b,r,n=2):
    r=min(a*.998,b*.998,r)
    return np.array([[(a-r)*s+r*cos(t),(b-r)*j+r*sin(t)] for i,(s,j) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for t in np.linspace(i*pi*.5,(i+1)*pi*.5,n+1)])
def solid(m,c,w,h,d,r,colour=1,axes=(X,Y,Z),n=2,lip=.0):
    # A thin radiused extrusion. Ends are split for flat shading.
    u,v,z=axes
    c=np.array(c)
    lip=min(w*.24,h*.24,d*.415,lip)
    levels=[(-d*.5,0),(d*.5,0)] if not lip else [(-d*.5,lip),(-d*.5+lip,0),(d*.5-lip,0),(d*.5,lip)]
    g=[c+np.outer(q[:,0],u)+np.outer(q[:,1],v)+k*z for k,b in levels for q in [rect(w*.5-b,h*.5-b,max(.001,r-b),n)]]
    surf(m,g,colour,True)
    cap(m,g[0][::-1],colour);cap(m,g[-1],colour)
def box(m,p,size,c=1,axes=(X,Y,Z)):
    p=np.array(p)
    q=np.array(size)[:,None]*np.asarray(axes)*.5
    for i in range(3):
        a,b=q[(i+1)%3],q[(i+2)%3]
        for s in (-1,1):
            u=p+s*q[i];cap(m,[u-a-b,u+a-b,u+a+b,u-a+b],c)
def base(axis):
    u=unit(np.cross(axis,Z if abs(axis[2])<.9 else Y))
    return u,np.cross(axis,u)
def turn(m,p,axis,profile,c=1,n=20,caps=False):
    axis=unit(axis)
    u,v=base(axis)
    t=np.arange(n)*tau/n
    circ=np.outer(np.cos(t),u)+np.outer(np.sin(t),v)
    ring=[p+k*axis+r*circ for k,r in profile]
    surf(m,ring,c,True)
    if caps:
        cap(m,ring[0],c if C(c).ndim<2 else C(c)[0,0])
        cap(m,ring[-1],c if C(c).ndim<2 else C(c)[-1,0])
def tube(m,path,r,c,n=5,loop=False):
    p=np.asarray(path)
    if loop:p=np.vstack((p,p[0]))
    t=np.arange(n)*tau/n
    g=[]
    for i,a in enumerate(np.gradient(p,axis=0)):
        a=unit(a)
        if i==0:u,v=base(a)
        v=unit(np.cross(a,u))
        u=np.cross(v,a)
        g.append(p[i]+r*(np.outer(np.cos(t),u)+np.outer(np.sin(t),v)))
    surf(m,g,c,True)
def rod(m,p,q,r,c,n=5):
    tube(m,[p,q],r,c,n)
def curve(data):
    a,b=np.array(data).T
    f=PchipInterpolator(a,b)
    return lambda v:float(f(max(a[0],min(v,a[-1]))))
def dot(p,r,c,axis=Z,m=M,n=8):
    turn(m,np.asarray(p),axis,[(0,r),(.002,r)],c,n,True)
def contour(m,p,u,v,a,b,r,t,c,n=2):
    tube(m,[np.asarray(p)+u*x+v*y for x,y in rect(a*.5,b*.5,r,n)],t,c,4,True)
def gcol(k):
    return [k,k,k]
W=1.212
front=-1.935
rear=2.006
# Rolled steel sides with pressed shoulder and two swage lines.
width=curve([(.175,.728),(.206,.756),(.248,.767),(.267,.765),(.286,.774),(.473,.792),(.666,.799),(.744,.795),(.756,.788),(.764,.789),(.773,.793),(.862,.768),(.92,.755)])
height=curve([(front,.808),(-1.65,.855),(-.855,.905),(.0,.91),(1.24,.919),(rear,.913)])
def side(s,z,h,o=0):
    dx=max(0,(abs(z)-1.745)/.263)**2
    k=max(0,min(1,(height(z)-h)/.026))
    shoulder=.022*(1-sqrt(1-(1-k)**2))
    return V(s*(width(h)-.054*dx-shoulder+o),h,z)
def lip(zc,r=.332):
    return [(zc-r,.186),(zc-r,.299)]+[(zc-r*cos(a),.299+r*sin(a)) for a in np.linspace(0,pi,19)[1:-1]]+[(zc+r,.299),(zc+r,.186)]
def colour(z,h):
    factor=max(.0,min(1,(.456-h)/.274))
    brown=np.array([.65,.594,.52])
    return np.ones(3)*(1-factor)+brown*factor
edges=[(z,.186) for z in [front,-1.92,-1.87,-1.782,-1.69]]+lip(-W)+[(z,.186) for z in np.linspace(-.82,.82,8)]+lip(W)+[(z,.186) for z in [1.681,1.79,1.878,1.95,1.983,rear]]
for s in (-1,1):
    body=[];shade=[]
    for z,b in edges:
        h=height(z)
        levels=[b]+[max(min(h-.03,j),b+.00019*i) for i,j in enumerate([.209,.251,.27,.295,.461,.64,.738,.753,.764,.775],1)]+[h-.022,h-.009,h-.002,h]
        body.append([side(s,z,j) for j in levels])
        shade.append([colour(z,j) for j in levels])
    surf(P,body,shade)
    for axle in [-W,W]:
        rings=[[side(s,z,h,o) for z,h in lip(axle,r)] for r,o in [(.331,-.033),(.331,.004),(.335,.012),(.343,.014),(.363,.009),(.376,-.0007)]]
        surf(P,rings)
        inside=np.asarray(rings[0]).copy(); inside[:,0]=s*.531
        surf(D,[inside,rings[0]],black);cap(D,inside,black)
        solid(D,[s*.689,.179,axle+.345],.185,.169,.018,.021,'292727',n=1)
        for k in (-1,1):
            dot([s*(.687+k*.066),.234,axle+.355],.005,'635c54',n=5)
    # Front and rear door pressings and rubber channels.
    paths=[[(-.84,.901),(-.846,.77),(-.845,.47),(-.835,.276),(-.81,.255),(.714,.254),(.791,.263),(.826,.296),(.846,.426),(.917,.562),(1.008,.648),(1.022,.77),(1.022,.917)],
           [(.127,.909),(.111,.774),(.105,.47),(.106,.256)]]
    for path in paths:
        pts=[path[0]]
        for v,w in zip(path,path[1:]):
            pts.extend(np.linspace(v,w,1+max(2,ceil(dist(v,w)/.047)))[1:])
        tube(D,[side(s,z,h,.0031) for z,h in pts],.00191,'242322',4)
    for h in [.269,.757]:
        tube(M,[side(s,z,h,.003) for z in np.linspace(-.867 if h<.3 else -1.902,.863 if h<.3 else 1.99,13)],.0024,'74716d',4)
    for z in [-.037,.856]:
        c=side(s,z,.816,.004)
        solid(M,c,.159,.058,.012,.008,'b6b6b3',(Z,Y,X*s),1)
        solid(D,c+s*.008*X,.144,.045,.009,.006,black,(Z,Y,X*s),1)
        solid(D,c+s*.016*X+.009*Y,.126,.023,.014,.006,'383738',(Z,Y,X*s),1)
        if z<0:dot(side(s,z,.753,.01),.009,zinc,X*s)
    c=side(s,-1.686,.709,.006)
    solid(D,c,.092,.043,.012,.006,rubber,(Z,Y,X*s),1)
    solid(A,c+X*s*.009,.082,.036,.009,.006,'ed8b26',(Z,Y,X*s),1)
    if s>0:
        tube(D,[side(s,1.56+z,.732+h,.004) for z,h in rect(.101,.069,.015)],.0022,trim,4,True)
    box(D,[s*.733,.217,0],[.066,.062,1.77],'363537')
    # Fine dried flecks in the wake of each wheel, clustered at the lower lip.
    rng=random.Random(301+s)
    for axle in [-W,W]:
        for step in range(104):
            z=axle+.372+rng.expovariate(8)
            h=.205+rng.expovariate(13)
            if z>=1.975 or h>.57:continue
            u=rng.uniform(.0015,.008)
            r=rng.uniform(.0009,.0038)
            cap(D,[side(s,z-u,h,.002),side(s,z+u,h+r,.002),side(s,z,h-r,.002)],rng.choice(['715c48','655440','50473a','958268']))
    # Satin upper door cap.
    tube(M,[side(s,z,height(z)-.032,.003) for z in np.linspace(-.827,1.837,15)],.0031,'8c8883',4)

# Nose and tail connected to the flanks through radiused returns.
def end(d,u,h,o=0):
    z=rear if d>0 else front
    p=side(1,z,h)
    dz=.029*(1-u*u)+.029*sqrt(max(0,1-u*u))
    t=max(0,min(1,(height(z)-h)/.035))
    dz-=.028*(1-sqrt(1-(1-t)**2))
    x=p[0]*(u+.075*u*(1-u*u))
    if d>0:
        # Drawn number-plate well, tapered return and a rolled lower edge.
        def step(q):q=max(0,min(q,1));return q*q*(3-2*q)
        inset=step((.349+.053*(.69-h)-abs(x))/.041)*step((h-.539)/.037)*step((.853-h)/.035)
        dz-=inset*.034
    return V(x,h,z+d*(dz+o))
for d,z in [(-1,front),(1,rear)]:
    hs=[.186,.209,.251,.274,.32,.49,.59,.731,.749,height(z)-.034,height(z)-.012,height(z)-.003,height(z)]
    us=np.sin(np.linspace(-pi/2,pi/2,21))
    uu=us
    if d>0:
        uu=np.unique(np.r_[us,[t*k for t in [.36,.38,.397,.407,.417,.427,.437,.447,.48] for k in [-1,1]]])
        hs=sorted(hs+[.536,.548,.562,.577,.665,.809,.821,.831,.84,.852])
    surf(P,[[end(d,u,h) for u in uu] for h in hs],[[colour(z,h) for u in uu] for h in hs])
    # Shock strip with rolled aluminium insert, rubber end caps and exposed bolts.
    zz=z+.071*d
    solid(D,[0,.385,zz],1.604,.139,.118,.023,'222225',n=3,lip=.016)
    solid(M,[0,.414,zz+.055*d],1.435,.064,.021,.01,'aca9a3',n=2,lip=.006)
    box(D,[0,.345,zz+.06*d],[1.458,.018,.009],black)
    for s in (-1,1):
        solid(D,[s*.744,.385,zz-.025*d],.121,.141,.182,.024,rubber,n=2,lip=.015)
        dot([s*.588,.414,zz+.067*d],.007,'6f706d',Z*d,n=6)
# Bonnet, windscreen and rear hatch.
def bonnet(u,t):
    p=end(-1,u,height(front))*(1-t)+V(u*side(1,-.855,height(-.855))[0],height(-.855),-.855)*t
    p[1]+=.019*t*(1-u*u)+sin(pi*t)*(.013*(1-u*u)+.009*exp(-((abs(u)-.694)/.135)**2))
    p[1]+=u**6*(height(p[2])-(1-t)*height(front)-t*height(-.855))
    p[0]+=u**7*(side(1,p[2],height(p[2]))[0]-((1-t)*side(1,front,height(front))[0]+t*side(1,-.855,height(-.855))[0]))
    return p
surf(P,[[bonnet(u,t) for u in us] for t in np.linspace(0,1,9)])
for s in (-1,1):
    tube(D,[bonnet(.87*s,t)+Y*.002 for t in np.linspace(0,1,9)],.0023,trim,4)
    for u in np.linspace(.103,.489,11):
        rod(D,bonnet(s*u,.796)+Y*.003,bonnet(s*u,.928)+Y*.003,.0048,'323134',4)
def roof(u,t):
    return V(u*(.622+.022*sin(pi*t)),1.408+.034*(1-u*u)+.014*sin(pi*t)-.011*t,(-.367+.047*u*u)*(1-t)+(1.842-.037*u*u)*t)
surf(P,[[roof(u,t) for u in np.sin(np.linspace(-pi/2,pi/2,15))] for t in np.linspace(0,1,9)])
for x in np.linspace(-.748,.748,5):
    tube(P,[roof(x,t)+Y*.002 for t in np.linspace(.113,.937,7)],.006,.9,4)
def glazing(d,u,v):
    c=bonnet(u,1) if d<0 else end(1,u,height(rear))
    return c*(1-v)+roof(u,float(d>0))*v+V(.008*u,.011,.014*d)*sin(pi*v)
for d in (-1,1):
    def window(u,t):
        w=.946 if d<0 else .927
        corner=.052*(abs(u)**10)
        v=.046+.893*t+corner*(1-2*t)
        return glazing(d,w*u*(1-.025*(2*t-1)**10),v)
    U=np.sin(np.linspace(-pi/2,pi/2,19));Q=np.linspace(0,1,9)
    surf(G,[[window(u,t) for u in U] for t in Q],'445463')
    for s in (-1,1):
        surf(P,[[window(s,t) for t in Q],[glazing(d,s,t) for t in Q]])
        tube(D,[window(s,t) for t in Q],.013,rubber,5)
    for t in (0,1):
        surf(P,[[window(u,t) for u in U],[glazing(d,u,t) for u in U]])
        tube(D,[window(u,t) for u in U],.012,rubber,5)
        tube(M,[window(u,t)+Z*d*.011 for u in U],.0024,zinc,4)
    if d>0:
        for t in np.linspace(.09,.909,10):
            tube(M,[window(u,t)+Z*.002 for u in np.linspace(-.95,.95,6)],.00093,'72513a',3)
        dot(window(.171,0)+Z*.014,.017,trim,Z,D)
        tube(D,[window(.171,.0)+Z*.022,window(.285,.034)+Z*.019,window(.492,.387)+Z*.021],.008,rubber,5)
        tube(D,[window(.492+.207*u,.387+.342*u)+Z*.024 for u in np.linspace(-1,1,6)],.009,black,4)
    else:
        for a,b in [(-.446,.197),(.263,.905)]:
            tube(D,[window(a,.0)-Z*.026,window(a+.104,.112)-Z*.015,window(a+.301,.113)-Z*.018],.007,trim,4)
            tube(D,[window(u,.117)-Z*.021 for u in np.linspace(a-.04,b,5)],.008,rubber,4)
# The six side windows lie on a common crowned surface. Uprights and the
# glass channel around each opening are separate from the transparent pane.
def flank(s,u,t):
    z=-.855+(rear+.855)*u
    lo=side(s,z,height(z))
    p=(1-t)*lo+t*roof(s,u)
    p+=V(.008*s,.011,(-.014+.028*u))*sin(pi*t)
    return p
for s in (-1,1):
    def f(u,t,o=0):return flank(s,u,t)+X*s*o
    splits=[(0,.026),(.327,.363),(.653,.686),(.952,1.)]
    for i,((a,b),(c,d)) in enumerate(zip(splits,splits[1:])):
        def pt(q,v):
            x=b+(c-b)*q
            taper=(abs(q-.5)*2)**8
            return f(x,.052+.843*v+.038*taper*(1-2*v))
        U=np.linspace(0,1,7)
        H=np.linspace(0,1,6)
        surf(G,[[pt(q,v) for q in U] for v in H],'3a4b58')
        for q,col in [(0,P if i==0 else D),(1,P if i==2 else D)]:
            edge=[pt(q,v) for v in H]
            surf(col,[edge,[f(a if not q else d,v) for v in H]],1 if col==P else trim)
            tube(D,edge,.012,rubber,4)
        for t in (0,1):
            edge=[pt(u,t) for u in U]
            surf(P,[edge,[f(b+(c-b)*q,t) for q in U]])
            tube(D,edge,.011,rubber,4)
            if t==0:tube(M,[p+X*s*.009 for p in edge],.0029,zinc,4)
        if i==1:
            tube(D,[pt(.797,t)+X*s*.001 for t in H],.009,trim,5)
    for i,(a,b) in enumerate(splits):
        for v in (0,1):
            surf(P,[[f(j,t) for j in [a,b]] for t in ([0,.095] if not v else [.855,1])])
        if i in (1,2):
            surf(P,[[f(a,t,.004),f(b,t,.004)] for t in H])
            tube(D,[f((a+b)*.5,t,.006) for t in H],.0025,black,4)
    gutter=[roof(s,t)+V(s*.007,.0,0.) for t in np.linspace(0,1,13)]
    tube(D,gutter,.009,trim,5);tube(M,[p+s*.007*X+Y*.004 for p in gutter],.0042,inox,4)
    # Brushed stainless steel channel at the base of the window.
    for q in [.148,.497,.817]:
        p=f(q,.052,.007)
        box(D,[s*.707,.886,p[2]+.086],[.012,.077,.012],trim)
    # Wing mirrors with wedge mounting, matte sockets and metal glass.
    cap(D,[f(.022,.061,.01),f(.025,.369,.007),f(.097,.066,.006)],trim)
    tube(D,[V(.758*s,.963,-.713),V(.818*s,.962,-.729),V(.847*s,1.003,-.73)],.021,trim,7)
    ax=(V(.9699,0,-.243*s),Y,V(.243*s,0,.9699))
    c=V(.853*s,1.023,-.74)
    solid(D,c,.192,.117,.086,.029,'252629',ax,3,.023)
    solid(M,c+ax[2]*.043,.166,.094,.006,.02,'919ba0',ax,3)
# Roof basket. Bent tube, double rails, slatted floor, bolted feet and braces.
for s in [-1,1]:
    for z in [-.056,1.023]:
        t=(z+.319)/2.124
        p=roof(s,t)
        solid(D,p+Y*.017,.055,.047,.107,.008,trim,n=1)
        tube(M,[p+.009*s*X,p+V(.006*s,.073,.0),V(.511*s,1.515,z)],.011,'8c8c88',6)
        dot(p+V(.032*s,.023,0),.007,inox,s*X)
    for z in [-.168,.235,.73,1.167]:
        rod(M,[.525*s,1.533,z],[.525*s,1.631,z],.007,'8e8980',6)
# Two diagonal braces keep the tray rigid and four rubber mounts isolate it.
for s in (-1,1):
    for z in [-.084,1.084]:
        rod(M,[s*.525,1.536,z],[s*.525,1.636,z+.115*(1 if z<0 else -1)],.0078,'90887d',5)
        box(D,[s*.517,1.534,z],[.029,.025,.054],'353433')
for z in [-.056,1.023]:
    solid(M,[0,1.511,z],1.28,.031,.047,.007,'96948e',n=1)
    for s in (-1,1):box(D,[.646*s,1.512,z],[.022,.032,.05],trim)
for x in np.linspace(-.421,.421,7):
    box(M,[x,1.529,.5],[.039,.014,1.364],'8b8679')
for y in [1.536,1.636]:
    contour(M,[0,y,.5],X,Z,1.06,1.394,.047,.011,'b4b1a7',4)
for z in [-.197,1.197]:
    for x in [-.376,0,.376]:
        rod(M,[x,1.533,z],[x,1.63,z],.008,zinc,5)
# Seats, wheel, head restraints, door panels, parcel shelf and driver.
box(D,[0,.25,.036],[1.397,.127,3.682],'252221')
box(D,[0,.337,.245],[1.44,.061,2.967],'312f31')
solid(D,[0,.797,-.639],1.452,.223,.326,.047,'282827',n=2,lip=.028)
solid(D,[-.357,.906,-.575],.424,.143,.223,.057,'1e1e1d',n=2)
steer=V(-.355,.916,-.404)
up=unit(V(0,1,.43));ax=unit(np.cross(X,up))
tube(D,[steer+.169*(X*cos(t)+up*sin(t)) for t in np.arange(20)*tau/20],.016,'1b1d1c',6,True)
solid(D,steer,.317,.055,.039,.025,trim,(X,up,ax))
rod(D,steer,steer-ax*.292,.033,'252422',8)
for s in (-1,1):
    box(D,[s*.716,.65,.345],[.043,.515,2.443],'393838')
    solid(D,[s*.351,.722,.261],.563,.551,.128,.059,'504a43',(X,up,ax),2,.038)
    solid(D,[s*.351,.488,-.031],.56,.158,.525,.054,'4e4740',n=2,lip=.037)
    for k in (-1,1):
        rod(M,[s*.351+k*.078,.944,.342],[s*.351+k*.078,1.09,.39],.007,zinc,5)
    solid(D,[s*.351,1.09,.391],.27,.157,.117,.048,'4e4941',(X,up,ax),3,.029)
solid(D,[0,.741,1.048],1.336,.477,.14,.071,'47423d',(X,up,ax),2,.039)
box(D,[0,.678,1.546],[1.389,.095,.85],'353233')
# A stylised neutral silhouette visible through the glazing.
def ell(m,p,r,c,N=10,H=7):
    surf(m,[[p+np.asarray(r)*V(cos(t)*cos(h),sin(h),sin(t)*cos(h)) for t in np.arange(N)*tau/N] for h in np.linspace(-pi/2,pi/2,H)],c,True)
ell(D,V(-.352,.825,.055),[.203,.277,.137],'354048')
ell(D,V(-.352,1.165,.028),[.095,.128,.103],'987b65')
ell(D,V(-.35,1.218,.044),[.101,.103,.111],'493932')
for sign in (-1,1):
    tube(D,[V(-.353+sign*.16,.979,.04),V(-.353+sign*.21,.827,-.153),V(-.353+sign*.152,.95,-.378)],.051,'38414a',7)
    ell(D,V(-.353+sign*.15,.962,-.379),[.043,.036,.048],'886859',7,5)
# Front lighting, polished reflectors and black louvered grille.
solid(D,[0,.653,-1.995],.793,.217,.037,.019,'101011',n=2)
for i in range(8):
    y=.564+i*.025
    box(D,[0,y,-2.015],[.764,.013,.028],'323435')
    box(M,[0,y+.006,-2.03],[.762,.002,.003],'676967')
for i in range(-4,5):box(D,[i*.079,.653,-2.014],[.008,.192,.019],'212220')
solid(M,[0,.654,-2.034],.056,.087,.011,.008,zinc,n=1)
box(D,[0,.654,-2.04],[.047,.078,.003],'1b2528')
tube(M,[V(-.015,.643,-2.044),V(.013,.666,-2.044),V(.002,.679,-2.044),V(-.01,.634,-2.044)],.003,inox,4)
for s in (-1,1):
    for x in [.253,.556]:
        q=bonnet(x*s,.969)
        solid(D,q+Y*.006,.023,.011,.029,.005,rubber,n=1)
    rod(D,[s*.642,.455,-1.993],[s*.642,.47,-2.041],.022,'252624',7)
for i in range(-2,3):solid(D,[i*.148,.272,-1.994],.117,.045,.02,.008,'171616',n=1)
for s in (-1,1):
    # Slight wrap across the front wings.
    bx=unit(V(1,0,.139*s)); bz=unit(np.cross(bx,Y))
    axes=(bx,Y,bz)
    pc=V(s*.568,.654,-1.983)
    solid(D,pc,.365,.221,.038,.018,rubber,axes,2,.006)
    solid(M,pc-.018*bz,.349,.197,.016,.018,'999582',axes,2)
    for u,w,m,c in [(-.041,.242,L,'efe6ca'),(.127,.074,A,'ed8b26')]:
        center=pc+s*bx*u-bz*.031
        solid(m,center,w,.169,.018,.012,c,axes,2,.005)
        for t in np.linspace(-.434,.434,11 if m==L else 4):
            q=center+bx*t*w-bz*.011
            rod(M,q+.079*Y,q-.079*Y,.00195,'d2ccbb' if m==L else '9e581d',4)
        contour(M,center-.01*bz,bx,Y,w,.17,.009,.0032,'aaa699',1)
        if m==L:
            for t in [-.054,-.031,.0,.031,.054]:
                q=center+Y*t-bz*.013
                rod(M,q-bx*.105,q+bx*.105,.00135,'beb8a3',4)
            turn(M,center,-bz,[(.013,.028),(.014,.036),(.015,.057),(.014,.061)],'eae3c9',16)
            dot(center-.015*bz,.022,'e0d9c6',-bz,M,12)
        for t in (-1,1):dot(center+bx*t*w*.407+Y*.072-bz*.012,.004,'777569',-bz,M,6)
# Rear hatch, vertical five-chamber lamps and recessed registration panel.
for s in (-1,1):
    tube(D,[end(1,u*s,h,.0017) for u,h in [(.793,.917),(.797,.878),(.791,.768),(.777,.57),(.765,.472),(.725,.454),(.35,.453),(.0,.453)]],.0021,'242322',4)
    ux=unit(V(1,0,-.161*s));uz=unit(np.cross(ux,Y)); axes=(ux,Y,uz)
    pc=V(s*.665,.69,2.033)
    solid(D,pc,.205,.368,.056,.023,'201b1a',axes,2,.009)
    solid(T,pc+.023*uz,.189,.35,.017,.017,'70161b',axes,2)
    pods=[(0,.117,.167,.081,B,'f51a13'),(-.051,.004,.064,.125,T,'ce0610'),(.036,.017,.092,.104,A,'f68b21'),(.036,-.104,.092,.095,M,'eadfd6'),(-.051,-.114,.064,.078,T,'ea121e')]
    for off,h,w,ht,m,c in pods:
        p=pc+.036*uz+ux*off*s+Y*h
        solid(m,p,w,ht,.014,.006,c,axes,1,.003)
        for i in [-.29,0,.29]:
            q=p+uz*.008+Y*ht*i
            rod(M,q-ux*w*.45,q+ux*w*.45,.0014,'ae4640' if m in [B,T] else ('b77a32' if m==A else '999d9e'),4)
    box(L,[s*.117,.817,2.06],[.057,.008,.024],'f5eedb')
    box(D,[s*.117,.816,2.062],[.062,.003,.021],'555250')
    for y in [.591,.783]:
        dot([.295*s,y,2.033],.004,'979491',n=6)

solid(D,[0,.851,2.079],.401,.062,.047,.013,trim,n=2,lip=.006)
box(M,[0,.875,2.105],[.349,.003,.004],'acaa9d')
dot([0,.508,2.067],.022,zinc,n=12)
dot([0,.508,2.071],.013,trim,n=9)
# Exhaust, resprayed underframe and rear axle.
rod(M,[.404,.197,1.78],[.439,.165,2.08],.029,'82776e',13)
dot([.439,.165,2.081],.024,'090907',Z,D,12)
box(D,[0,.22,W],[1.223,.066,.082],'292724')
ell(D,V(0,.236,W),[.107,.11,.08],'36312e')
# Small original badge above the number.
font={
'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],'2':['111','001','111','100','111'],'4':['101','101','111','001','001'],'6':['111','100','111','101','111'],'8':['111','101','111','101','111'],
'A':['010','101','111','101','101'],'C':['111','100','100','100','111'],'H':['101','101','111','101','101'],'M':['101','111','111','101','101'],'P':['111','101','111','100','100'],
'B':['110','101','110','101','110'],'R':['110','101','110','101','101'],'I':['111','010','010','010','111'],'Z':['111','001','010','100','111']}
def stencil(word,c,h,w,s,m,col):
    for i,letter in enumerate(word):
        if letter==' ':continue
        for j,row in enumerate(font[letter]):
            for k,bit in enumerate(row):
                if bit=='0':continue
                q=c+X*(i-(len(word)-1)*.5+(k-1)*.231)*w*s+Y*(2-j)*h*.2
                u=X*.126*w;v=Y*.104*h
                cap(m,[q-u-v,q+u-v,q+u+v,q-u+v],col)
stencil('BRIZ 04',V(0,.85,2.104),.024,.029,1,M,'ebe7de')
for d,y,z in [(1,.683,2.041),(-1,.376,-2.084)]:
    solid(D,[0,y,z],.542,.137,.018,.009,black,n=1)
    solid(D,[0,y,z+d*.01],.523,.112,.005,.006,'ebe8db',n=1)
    box(D,[-d*.239,y,z+.014*d],[.04,.104,.002],'234c84')
    box(D,[-d*.239,y+.016,z+.016*d],[.027,.009,.002],'f3c23c')
    stencil('AH 2614 CM',V(.019*d,y,z+d*.015),.074,.047,d,D,'111216')
# Pressed-steel road wheels. The groups are located exactly at each hub.
for name,s,z in [('FL',-1,-W),('FR',1,-W),('RL',-1,W),('RR',1,W)]:
    group=name
    p=origin[group]=V(s*(.683 if z<0 else .686),.299,z)
    axis=s*X
    tyre=[(-.071,.169),(-.081,.2),(-.086,.242),(-.076,.276),(-.068,.292),(-.059,.299),(-.044,.299),(-.04,.295),(-.032,.298),(.029,.299),(.034,.295),(.04,.299),(.062,.299),(.072,.289),(.081,.268),(.086,.233),(.084,.204),(.077,.176),(.063,.169)]
    tones=['151412','181716','1a1918','292623','322e29','36312c','342e28','181715','322e29','342f2a','11100e','35312c','37312b','39332e','322f2c','262424','211f1e','171614','101010']
    turn(R,p,axis,tyre,np.array([C(t) for t in tones])[:,None,:],32)
    turn(R,p,axis,[(.083,.243),(.087,.245),(.086,.247)],'32312e',28)
    for th in np.arange(32)*tau/32:
        u=Y*cos(th)+Z*sin(th);v=-Y*sin(th)+Z*cos(th)
        for k in (-1,1):
            q=p+u*.299+axis*.047*k
            cap(R,[q+v*.003-axis*k*.008,q-v*.003-axis*k*.008,q-v*.02+axis*.024*k-u*.009,q-v*.013+axis*.024*k-u*.009],'131313')
    # Rim profile, dish, bright lip and ventilation apertures
    rim=[(-.067,.169),(.075,.17),(.082,.174),(.087,.169),(.085,.163),(.068,.154),(.042,.146),(.041,.132),(.059,.122),(.072,.113),(.078,.08),(.072,.064),(.071,.032)]
    tint=['282726','514e49','98948a','dedad0','b3b0a7','817e75','58554f','484744','a49f97','c3bfb7','a9a69f','6b665e','78756f']
    turn(M,p,axis,rim,np.array([C(t) for t in tint])[:,None,:],28,True)
    for th in np.arange(8)*tau/8:
        u=Y*cos(th)+Z*sin(th);v=-Y*sin(th)+Z*cos(th)
        c=p+axis*.067+u*.127
        tang=unit(u-.79*axis)
        pts=[c+v*.023*cos(t)+tang*.014*sin(t) for t in np.arange(8)*tau/8]
        surf(M,[[c+(x-c)*1.147+axis*.001 for x in pts],pts],'847e70',True)
        cap(R,pts,'161617')
    for th in np.arange(4)*tau/4:
        c=p+.078*axis+.052*(Y*cos(th)+Z*sin(th))
        turn(R,c,axis,[(-.007,.014),(.002,.012)],'171716',8,True)
        turn(M,c,axis,[(.002,.009),(.012,.009)],'787266',6,True)
    turn(M,p,axis,[(.072,.035),(.088,.035),(.098,.029),(.101,.014)],'a6a296',16,True)
    dot(p+axis*.101,.012,black,axis,R)
# Store materials once and batch all components by moving node and material.
doc={'asset':{'version':'2.0','generator':'Terrikon Briz 04 coachbuilder'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':materials,'accessors':[],'bufferViews':[]}
buf=bytearray()
def acc(data,dtype,kind,normalized=False):
    while len(buf)%4:buf.append(0)
    a=np.asarray(data,dtype=dtype)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,'target':34963 if kind=='SCALAR' else 34962})
    buf.extend(a.tobytes())
    ac={'bufferView':len(doc['bufferViews'])-1,'componentType':{'f':5126,'H':5123,'B':5121}[dtype],'count':len(a),'type':kind}
    if normalized:ac['normalized']=True
    if dtype=='f':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    doc['accessors'].append(ac)
    return len(doc['accessors'])-1
verts=faces=calls=0
coords=[]
for name,geo in parts.items():
    i=len(doc['nodes'])
    doc['scenes'][0]['nodes'].append(i)
    doc['nodes'].append({'name':name,'translation':origin[name].tolist(),'mesh':i})
    prim=[]
    doc['meshes'].append({'name':name,'primitives':prim})
    for m,(v,f,col) in geo.items():
        p=np.asarray(v);tri=np.asarray(f)
        a,b,c=p[tri].transpose((1,0,2))
        nor=np.cross(b-a,c-a)
        keep=np.linalg.norm(nor,axis=1)>1.e-12
        nor=nor[keep]
        used,back=np.unique(tri[keep].reshape(-1),return_inverse=True)
        tri=back.reshape(-1,3)
        p=p[used];col=np.asarray(col)[used]
        n=np.zeros_like(p)
        for corner in tri.T:np.add.at(n,corner,nor)
        n[np.linalg.norm(n,axis=1)<1.e-12]=Y
        n/=np.maximum(1e-12,np.linalg.norm(n,axis=1,keepdims=True))
        attrs={'POSITION':acc(p,'f','VEC3'),'NORMAL':acc(n,'f','VEC3')}
        if np.min(col)<1:
            colours=np.clip(col*255+.5,0,255).astype('B')
            colours=np.column_stack([colours,np.full(len(col),255,dtype='B')])
            attrs['COLOR_0']=acc(colours,'B','VEC4',True)
        assert len(p)<65535
        prim.append({'attributes':attrs,'material':int(m),'indices':acc(tri.flatten(),'H','SCALAR')})
        verts+=len(p);faces+=len(tri);calls+=1
        coords.extend(p+origin[name])
        print(name,materials[m]['name'],len(tri))
while len(buf)%4:buf.append(0)
doc['buffers']=[{'byteLength':len(buf)}]
metadata=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
metadata+=b' '*(-len(metadata)%4)
with open('wagon.glb','wb') as out:
    out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
    out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
print(verts,'vertices',faces,'triangles',calls,'primitives')
print(np.min(coords,axis=0),np.max(coords,axis=0),np.ptp(coords,axis=0))
