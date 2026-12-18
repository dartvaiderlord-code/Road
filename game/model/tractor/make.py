"""Rosa 80, original tractor. Metres, +Y up, +Z to nose."""
import json, struct, random
import numpy as np
from math import *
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

pa=material('Chalked enamel',metal=.238,rough=.448)
st=material('Iron',metal=.613,rough=.51)
rub=material('Earth',rough=.88)
trim=material('Seals',metal=.056,rough=.56)
glass=material('Aged glass',metal=.252,rough=.17,opacity=.39)
lens=material('Optics',metal=.36,rough=.156)
ad=material('Lettering',rough=.49)
chrome=material('Steel',metal=.79,rough=.275)
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import map_coordinates
from io import BytesIO
def jpeg(a):
    s=BytesIO()
    Image.fromarray(np.uint8(np.clip(a,0,255))).save(s,'JPEG',quality=90)
    return s.getvalue()
rand=np.random.default_rng(413)
y,x=np.indices((512,512))/512
def f(n,ny=None):
    if not ny:ny=n
    return map_coordinates(rand.normal(size=(ny,n)),[y*ny,x*n],mode='grid-wrap',order=2)
a,b,c,d,e=f(5),f(16),f(64),f(220),f(512)
z=a*.59+b*.5+c*.4+d*.31+e*.29
oxide=np.clip((z-1.42)*2.59,0,1)[...,None]
grime=np.clip(f(180,7)*7+a*8+c*3+d*4+e*5+240,120,255)[...,None]
pat=np.broadcast_to(grime,(512,512,3))*(1-oxide)+oxide*V(150,88,45)
soil=np.clip(z*46+f(12)*29-6,0,106)[...,None]
tire=217+soil*V(.36,.015,-.642)+(12*e+16*d-13*a)[...,None]
img=Image.new('RGB',(512,256),'#182d3b')
dr=ImageDraw.Draw(img)
dr.rectangle((375,0,512,96),'#cb501e')
dr.rectangle((0,3,511,92),outline='#efe3bf',width=3)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',72)
dr.text((186,46),'Р О С А',anchor='mm',font=font,fill='#f2e9cc')
dr.text((445,46),'80',anchor='mm',font=font,fill='#f2e9cc')
dr.rectangle((3,102,205,252),fill='#e8dfbc',outline='#393a37',width=7)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',61)
dr.text((104,142),'0814',anchor='mm',font=font,fill='#303431')
dr.text((104,208),'РФМ',anchor='mm',font=font,fill='#303431')
dr.rectangle((210,101,510,252),fill='#91421f')
dr.rectangle((215,106,505,247),fill='#cc7836',outline='#361b08',width=6)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',44)
dr.text((360,145),'ВНИМАНИЕ',anchor='mm',font=font,fill='#33251a')
for i in range(6):dr.line((237,186+i*8,485-i*i*3,186+i*8),fill='#51412a',width=4)
textures=[('Enamel and oxidized steel',jpeg(pat)),('Earth and rubber',jpeg(tire)),('Hood badge',jpeg(np.asarray(img)*pat[:256]/255))]
coords={'logo':(.002,.003,.998,.369),'plate':(.007,.401,.397,.981),'oil':(.411,.398,.99,.982)}
for m,i in [(pa,0),(st,0),(rub,1),(ad,2)]:
    materials[m]['pbrMetallicRoughness']['baseColorTexture']={'index':i}
parts=defaultdict(lambda:defaultdict(lambda:[[],[],[],[]]))
origin={'Rosa':V(0,0,0)}
group='Rosa'
rng=random.Random(2421)
def mesh(m,p,f,c,uv=None):
    v,t,j,tc=parts[group][m]
    p=np.asarray(p)-origin[group]
    t.extend(np.asarray(f)+len(v))
    v.extend(p)
    j.extend(np.broadcast_to(C(c),p.shape))
    if m in [pa,st,rub]:
        height=np.ptp(p[:,1])
        uv=np.column_stack(((p[:,0]+p[:,2]*.94)/1.49,(p[:,1] if height>.014 else p[:,2])/-1.33))
        if height<.014:uv[:,0]=p[:,0]/1.49
    if uv is not None:tc.extend(uv)
def label(name,p,w,h,u=X,v=Y,tint=1):
    a,b,c,d=coords[name]
    q=np.asarray(p);U=u*w*.5;V0=v*h*.5
    mesh(ad,[q-U+V0,q-U-V0,q+U-V0,q+U+V0],[[0,1,2],[0,2,3]],tint,[(a,b),(a,d),(c,d),(c,b)])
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
def bolt(m,p,axis,r,d,c,n=8):
    turn(m,np.array(p),axis,[(0,r),(d,r)],c,n,True)
blue='387fa8'; sky='619abf'; ox='875238'; teal='2d5a74'; dusk='183848'
coal='212425'; rubber='2a2a27'; grey='424644'; pale='ded6bc'; cream='ede4cd'
iron='514b43'; rust='73523c'; nickel='bdbaa7'; gold='d29133'; red='ae2616'; black='14191c'
def beam(m,p,q,w,h,c,side=X):
    a=V(*p);b=V(*q)
    z=unit(b-a);y=unit(np.cross(z,side))
    box(m,(a+b)*.5,(w,h,np.linalg.norm(b-a)),c,(np.cross(y,z),y,z))
def grade(code,levels):
    return C(code)*np.asarray(levels)[:,None,None]
def ring(m,p,u,r,t,c,n=18,k=5):
    a,b=base(u)
    tube(m,[p+r*(a*cos(t0)+b*sin(t0)) for t0 in np.arange(n)*tau/n],t,c,k,True)
def wheel(s,back):
    # Contact patch. Radius is measured at the top of each chevron.
    R,W,B,S,z,T=(.811,.438,.433,.825,-1.19,21) if back else (.515,.261,.29,.788,1.19,16)
    p=V(s*S,R-.013,z); u=s*X
    profile=[(-.36,B*.976),(-.415,B*.993),(-.493,B+.04),(-.512,B+(R-B)*.5),(-.475,R*.889),(-.343,R*.928),(-.2,R*.937),(.2,R*.937),(.342,R*.928),(.475,R*.889),(.512,B+(R-B)*.5),(.495,B+.048),(.452,B+.016),(.424,B+.004),(.37,B*.974)]
    turn(rub,p,u,[(w*W,r) for w,r in profile],grade('3a3936',[.41,.7,.74,.98,1.19,.7,.75,.75,.82,1,1.12,.97,.65,.76,.53]),40 if back else 30)
    for k in range(T):
        for j in [-1,1]:
            a=(k+.39*(j==1))*tau/T
            # Swept cast lugs. The shoulder flares into a paddle; the centre is staggered.
            def paddle(t,e,m):
                ang=a+t*.268+e*(.056-.011*m)*(.94 if back else 1.17)
                rad=R*((.932 if not m else .999)-.048*t**4)
                off=W*j*(.525*t-.034+e*.017-m*.014)
                q=p+u*off+rad*(cos(ang)*Y+sin(ang)*Z)
                q[1]=max(0,q[1])
                return q
            tint=C(rng.choice(['514a40','48433d','53493c','413c34','443f37','574b3e']))*rng.uniform(.83,1.08)
            for ed in [-1,1]:
                a0=[paddle(t,ed,0) for t in (0,.58,1)]
                a1=[paddle(t,ed,1) for t in (0,.58,1)]
                surf(rub,[a0,a1],tint*np.array([.50,1])[:,None,None])
            surf(rub,[[paddle(t,h,1) for h in [-1,1]] for t in (0,.58,1)],tint)
            for t in [0,1]:cap(rub,[paddle(t,h,l) for h,l in [(-1,0),(-1,1),(1,1),(1,0)]],tint*.76)
    # Bent rim with return lip, pale dished stamped plate, forged hub and individual nuts.
    wheelprof=[(-.43,1.01),(-.41,.939),(-.18,.92),(.21,.91),(.412,.944),(.421,.971),(.45,.982),(.448,1.008),(.422,1.017)]
    turn(pa,p,u,[(a*W,r*B) for a,r in wheelprof],grade(pale,[.37,.52,.65,.57,.84,1,1.13,.91,.66]),32)
    turn(pa,p,u,[(a*W,r*B) for a,r in [(.157,.933),(.163,.823),(.196,.768),(.247,.747),(.268,.621),(.218,.55),(.214,.245)]],grade(pale,[.37,.62,.97,1.16,.85,.77,.94]),28)
    turn(st,p,u,[(.222*W,.42*B),(.27*W,.472*B),(.333*W,.449*B),(.345*W,.316*B),(.53*W,.254*B),(.584*W,.23*B)],teal,20,True)
    bolt(st,p+.56*W*u,u,.142*B,.04,iron,14)
    for i in range(8 if back else 6):
        a=tau*i/(8 if back else 6);d=cos(a)*Y+sin(a)*Z
        bolt(st,p+u*W*.328+d*.382*B,u,.050*B,.026,rng.choice([rust,iron,nickel]),6)
        bolt(trim,p+u*W*.260+d*.677*B,u,.073*B,.008,'302f2a',7)
    ring(rub,p+u*.512*W,u,B*.52+R*.48,.006,'373834',32,4)
    rod(st,p-u*.24,u*.144+(p-u*S),B*.292,iron,12)
for s in (-1,1):
    wheel(s,True);wheel(s,False)
# Ladder frame, gearbox, front axle pivot and four-cylinder long block.
solid(st,(0,.527,.114),.476,.311,3.126,.065,dusk,lip=.022)
solid(st,(0,.762,-.912),.61,.474,1.285,.12,iron,lip=.026)
solid(st,(0,.79,.146),.54,.428,1.075,.095,teal)
solid(st,(0,.975,.76),.59,.523,1.046,.098,'315665',lip=.026)
solid(st,(0,.972,1.492),.723,.724,.511,.047,'233139')
solid(st,(0,.531,1.19),.346,.284,1.28,.071,iron,(Z,Y,X))
for s in (-1,1):
    u=s*X
    box(st,(s*.304,.613,.862),(.083,.142,1.845),teal)
    for i in range(8):
        bolt(st,(s*.341,.624,.076+i*.23),u,.022,.021,rust,6)
    beam(st,(0,.56,.67),(s*.598,.51,1.169),.062,.056,iron,Y)
    rod(st,V(s*.475,.589,1.188),V(s*.538,.915,1.193),.026,teal,8)
    for i in range(4):
        z=.328+i*.229
        bolt(st,(s*.277,.994,z),u,.097,.034,teal,10)
        tube(st,[(s*.332,.805,z-.117),(s*.363,.829,z-.036),(s*.363,1.044,z-.016),(s*.362,1.131,z+.024),(s*.286,1.157,z+.042)],.014,iron,5)
    turn(st,V(s*.328,.858,.356),Z,[(-.154,.093),(-.09,.11),(.233,.11),(.287,.082)],dusk,12,True)
    for y in (.774,1.15):
        tube(trim,[(s*.31,y,-.066),(s*.381,y+.026,.174),(s*.392,y-.066,.667),(s*.425,y-.056,1.016),(s*.323,y+.074,1.245)],.024,rubber,7)
    bolt(st,(s*.349,.956,1.059),Y,.069,.214,ox,12)
    bolt(st,(s*.349,1.144,1.059),Y,.081,.052,iron,12)
# Radiator, chamfered bonnet, split grille and weight plates.
solid(pa,(0,1.251,1.51),.841,.844,.552,.08,blue,lip=.026)
solid(pa,(0,1.487,.872),.851,.337,1.791,.077,blue,lip=.017)
solid(pa,(0,1.637,.884),.87,.115,1.809,.053,sky,lip=.014)
solid(pa,(0,1.704,.876),.391,.056,1.511,.026,blue,lip=.007)
solid(trim,(0,1.237,1.786),.739,.762,.043,.063,coal)
solid(st,(0,1.237,1.818),.689,.716,.03,.045,black)
for i in range(11):box(st,((i-5)*.057,1.213,1.837),(.016,.637,.018),grey)
for i in range(9):box(pa,(0,.951+i*.074,1.851),(.676,.024,.044),teal if i<3 else blue)
box(pa,(0,1.237,1.878),(.039,.737,.04),sky)
solid(st,(0,1.457,1.903),.137,.095,.026,.037,nickel)
solid(trim,(0,1.457,1.919),.107,.069,.017,.024,teal)
for s in (-1,1):
    beam(pa,(0,1.433,1.928),(.039*s,1.473,1.928),.017,.01,pale,Z)
    u=s*X
    label('logo',(.428*s,1.459,.632),.894,.157,-s*Z)
    for i in range(15):
        box(trim,(s*.424,1.46,1.248+i*.032),(.009,.17,.014),dusk)
    box(pa,(s*.424,1.344,.914),(.021,.023,1.576),sky)
    beam(st,(s*.317,.866,1.559),(s*.605,.974,1.574),.052,.057,iron,Y)
    q=V(.578*s,1.082,1.629)
    turn(st,q,Z,[(-.133,.033),(-.091,.089),(-.037,.113),(.026,.119),(.056,.118)],coal,18,True)
    turn(chrome,q,Z,[(.056,.119),(.074,.118),(.077,.097)],nickel,18)
    turn(lens,q,Z,[(.073,.1),(.083,.09),(.092,.048),(.094,.012)],'eddfbd',18,True)
    box(st,(s*.58,.878,1.617),(.15,.081,.105),coal)
    box(lens,(s*.58,.878,1.679),(.128,.061,.041),'dc741b')
box(st,(0,.72,1.822),(1.041,.156,.135),iron)
for i in range(-4,5):
    solid(st,(.081*i,.693,1.957),.37,.354,.074,.068,rng.choice([iron,grey,'55524b',rust]),(Z,Y,X),n=1,lip=.007)
rod(st,V(-.399,.688,2.088),V(.399,.688,2.088),.019,iron)
for s in [-1,1]:bolt(st,V(.37*s,.689,2.086),s*X,.038,.033,nickel,6)
# Exhaust muffler and mushroom intake, riveted stack.
q=V(-.289,1.653,.847)
turn(st,q,Y,[(0,.093),(.063,.093),(.068,.048),(.146,.047),(.176,.086),(.202,.098),(.576,.098),(.607,.091),(.625,.042),(.79,.042)],grade('594338',[.7,1,.71,.9,1,1.35,1.14,.91,.64,.65]),16,True)
for y in (.21,.574):bolt(st,q+y*Y,Y,.102,.016,iron,16)
tube(st,[q+.776*Y,q+.896*Y,q+.933*Y-.017*Z,q+.981*Y-.079*Z],.044,coal,12)
bolt(trim,q+.981*Y-.079*Z,unit(Y-Z),.038,.002,black,12)
turn(st,V(.25,1.636,.321),Y,[(0,.084),(.09,.084),(.105,.058),(.217,.058),(.239,.099),(.328,.099),(.353,.119),(.393,.083),(.414,.019)],grey,16,True)
# Cab tub. The footwell steps in between the tyres. Window sections
# follow the sloping A-pillars, the upper part of the rear fender is flat.
solid(st,(0,1.079,-.731),1.088,.188,1.603,.049,dusk)
solid(pa,(0,1.385,-.826),1.109,.554,1.739,.066,blue,lip=.026)
solid(trim,(0,1.664,-.804),1.131,.077,1.699,.023,coal)
box(pa,(0,1.553,-1.69),(1.098,.389,.072),teal)
for s in (-1,1):
    u=s*X
    # Alloy rear mudguard, rolled edge and dark flexible rubber flap.
    outline=[(-2.082,1.141),(-1.938,1.442),(-1.697,1.691),(-1.612,1.738),(-.811,1.738),(-.668,1.692),(-.421,1.432),(-.289,1.143),(-.24,.878)]
    g=[V(s*1.117,y,z) for z,y in outline]
    surf(pa,[g,[a-u*.571 for a in g]],blue)
    surf(pa,[g,[a-Y*.062 for a in g]],teal)
    tube(pa,g,.012,sky,5)
    for i in [1,3,5,7]:bolt(st,g[i]-.033*Y,u,.013,.011,nickel,6)
    box(rub,(s*.861,.989,-2.083),(.507,.361,.034),rubber)
    box(st,(s*.861,1.138,-2.11),(.511,.043,.02),iron)
    for i in range(3):bolt(st,(s*(.68+i*.185),1.135,-2.118),-Z,.015,.013,rust,6)
    # Dark framing, inner wheel arch, door and separate inset side panes.
    def sidepoly(m,x,path,c):
        cap(m,[V(s*x,y,z) for z,y in path],c)
    sidepoly(pa,.558,[(-1.705,1.682),(-.798,1.692),(-.303,1.124),(.099,1.124),(.099,1.76),(-1.705,1.76)],blue)
    sidepoly(trim,.586,[(-.815,1.74),(-.349,1.08),(.092,1.08),(.092,1.74)],dusk)
    sidepoly(pa,.59,[(-.775,1.74),(-.334,1.103),(.077,1.103),(.077,1.74)],blue)
    sp=lambda z,y:V(s*.596,y,z)
    for path in [[(-1.657,1.769),(-1.086,1.769),(-1.086,2.638),(-1.657,2.638)],[(-1.004,1.769),(.049,1.769),(-.157,2.638),(-1.004,2.638)]]:
        sidepoly(glass,.596,path,'6b94a0')
        ps=[sp(z,y) for z,y in path]
        tube(trim,ps,.027,coal,6,True)
    for a,b,w in [((-1.69,1.722),(-1.69,2.676),.085),((-1.044,1.71),(-1.044,2.681),.076),((.099,1.714),(-.147,2.682),.093),((-1.71,1.733),(.121,1.733),.079)]:
        beam(pa,sp(*a),sp(*b),.076,w,blue)
    box(trim,(s*.641,2.193,-1.049),(.015,.897,.012),coal)
    solid(trim,sp(-.829,1.69)+u*.046,.164,.058,.035,.024,coal,(Z,Y,X),n=1)
    rod(chrome,sp(-.896,1.7)+u*.073,sp(-.762,1.7)+u*.073,.011,nickel,6)
    for y in [1.32,1.657]:
        bolt(pa,sp(.072,y)+u*.009,Y,.023,.091,teal,7)
    tube(st,[sp(-.032,1.23),sp(-.025,1.257)+u*.07,sp(-.025,1.567)+u*.07,sp(-.032,1.60)],.016,iron,7)
    # Steps, expanded treads and mirror bracket.
    for z in (-.187,.153):
        beam(st,(s*.399,1.111,z),(s*.672,.476,z),.023,.043,iron,Z)
    for i in range(3):
        q=sp(-.016,.482+i*.22)+u*(.119-i*.033)
        box(st,q,(.254,.038,.431),iron)
        for j in range(6):box(trim,q+Y*.021+Z*(j-2.5)*.064,(.228,.006,.031),coal)
        box(st,q+.126*u,(.018,.046,.428),nickel)
    tube(st,[sp(-.101,2.562),sp(-.102,2.589)+u*.113,sp(-.091,2.587)+u*.318,sp(.076,2.571)+u*.393,sp(.08,2.292)+u*.394],.015,coal,6)
    rod(st,sp(-.031,2.242),sp(-.094,2.59)+u*.262,.011,coal)
    solid(trim,sp(.079,2.368)+u*.397,.165,.31,.057,.033,coal,n=2,lip=.008)
    solid(chrome,sp(.046,2.368)+u*.397,.148,.291,.012,.029,'a7b3b0')
    # Front segmented tyre guard.
    Q=V(s*.784,.502,1.19)
    path=[Q+(Y*cos(a)+Z*sin(a))*.626 for a in np.linspace(-1.408,.786,15)]
    surf(st,[[p+.156*u for p in path],[p-.156*u for p in path]],grey)
    surf(st,[[p+.156*u for p in path],[p+.156*u-.021*Y for p in path]],iron)
    for i in (3,10):
        beam(st,Q-.237*u,path[i]-.151*u,.024,.044,iron)
    # Tail electric cluster with reflectors.
    box(st,(s*.902,1.569,-1.891),(.297,.147,.165),coal)
    for c,x in [('b22c20',.834),('ee8427',.967)]:
        solid(lens,(s*x,1.57,-1.984),.126,.101,.039,.018,c,n=1,lip=.006)
    box(st,(s*.751,1.759,-1.529),(.145,.055,.218),teal)
    turn(st,V(s*.751,1.861,-1.581),-Z,[(-.145,.021),(-.056,.087),(.03,.089)],coal,12,True)
    bolt(lens,(s*.751,1.861,-1.615),-Z,.078,.017,cream,12)
# Windscreen, rear glass and wiper. Roof is crowned with molded raised ribs.
cap(glass,[(-.59,1.767,.087),(.59,1.767,.087),(.59,2.661,-.135),(-.59,2.661,-.135)],'7d9da2')
cap(glass,[(-.59,1.767,-1.689),(.59,1.767,-1.689),(.59,2.661,-1.689),(-.59,2.661,-1.689)],'70959c')
for z,h in [(0.081,1.734),(-1.693,1.744),(-.127,2.651),(-1.687,2.651)]:
    box(pa,(0,h,z),(1.226,.075,.092),teal if h<2 else blue)
    box(trim,(0,h+(.041 if h<2 else -.041),z),(1.163,.03,.046),coal)
for s in [-1,1]:
    rod(trim,(s*.562,1.767,.092),(s*.562,2.662,-.129),.021,coal)
    rod(trim,(s*.562,1.766,-1.701),(s*.562,2.666,-1.701),.023,coal)
rod(trim,(.049,2.655,-.085),(-.191,2.097,.071),.011,black)
beam(trim,(-.041,2.375,-.006),(-.348,1.804,.133),.022,.031,black,X)
solid(trim,(0,2.679,-.905),1.386,1.816,.052,.13,coal,(X,Z,Y),n=3)
solid(pa,(0,2.749,-.905),1.4,1.835,.131,.114,pale,(X,Z,Y),n=3,lip=.031)
for i in range(-3,4):
    solid(pa,(i*.153,2.823,-.924),.068,1.452,.028,.033,cream,(X,Z,Y),n=1,lip=.005)
for s in (-1,1):
    solid(trim,(s*.528,2.731,.013),.189,.081,.069,.032,coal,n=1)
    solid(lens,(s*.528,2.73,.05),.161,.056,.021,.023,'db8326',n=1)
q=V(.491,2.814,-1.441)
bolt(st,q,Y,.109,.066,coal,12)
turn(lens,q,Y,[(.065,.103),(.087,.103),(.182,.089),(.216,.076),(.226,.055)],'d7811a',14,True)
# Operator cabin visible from all four sides.
solid(trim,(0,1.779,-1.145),.513,.133,.523,.056,'302c2a',lip=.024)
solid(trim,(0,1.997,-1.404),.493,.461,.117,.086,'382f2a',lip=.036)
for i in range(5):box(trim,(0,1.861+i*.067,-1.345),(.381,.009,.012),coal)
solid(st,(0,1.744,-.139),.577,.249,.279,.049,grey)
ax=unit(Y-Z)
C0=V(0,1.706,-.292)
rod(st,C0,C0+.448*ax,.033,coal,10)
ring(trim,C0+.438*ax,ax,.217,.022,black,20,6)
for i in range(3):
    a=tau*i/3
    rod(st,C0+.386*ax,C0+.438*ax+.211*(cos(a)*X+sin(a)*unit(Y+Z)),.013,grey,6)
for i in range(3):
    q=V(.321+i*.061,1.945,-.806+i*.079)
    rod(st,q-.27*Y-.076*Z,q,.012,iron,6)
    bolt(trim,q,Y,.029,.045,coal,8)
# Three point linkage. A pair of lift cylinders support splayed lower links.
solid(st,(0,.939,-1.669),.695,.59,.463,.073,dusk,lip=.024)
bolt(st,(0,.79,-1.879),-Z,.115,.111,iron,14)
bolt(st,(0,.79,-1.977),-Z,.046,.098,nickel,10)
for s in [-1,1]:
    u=s*X
    A=V(s*.228,.648,-1.504)
    B=V(s*.45,.491,-2.201)
    D=V(s*.306,1.121,-1.835)
    E=V(s*.397,1.232,-2.041)
    F=V(s*.408,.55,-2.043)
    beam(st,A,B,.061,.084,iron)
    beam(st,D,E,.086,.091,teal)
    rod(st,D,F,.046,teal,9)
    rod(chrome,F,E,.019,nickel,9)
    rod(st,E,F+(E-F)*.416,.039,iron,9)
    for p in [B,D,E,F]:
        bolt(st,p-.052*u,u,.071,.104,rust,10)
        bolt(st,p+.051*u,u,.032,.018,nickel,6)
    for j in range(2):
        v=.046*j*u
        tube(trim,[D+v,D+.049*Y+v,E+.069*Y+.024*Z+v,E+.097*Y+.232*Z+v,E+.204*Y+.332*Z+v,E+.302*Y+.392*Z+v],.012,coal,6)
box(st,(0,.504,-2.187),(.846,.05,.083),iron)
box(st,(0,.514,-2.205),(.188,.081,.171),rust)
bolt(chrome,(0,.559,-2.23),Y,.034,.054,nickel,8)
beam(st,(0,1.047,-1.83),(0,.621,-2.163),.069,.074,iron)
# Wear clusters and fasteners. Vehicle graphics use the same packed atlas.
solid(st,(.337,1.492,-1.741),.331,.248,.041,.016,iron,n=1)
label('plate',(.337,1.492,-1.764),.321,.237,-X)
for x0 in [.211,.463]:bolt(st,(x0,1.585,-1.766),-Z,.009,.006,iron,6)
for s in (-1,1):
    u=s*X
    label('oil',(.594*s,1.399,-.081),.138,.071,-s*Z)
    # Mirror tie, bonnet latches, cabin seals and small fasteners.
    box(pa,(s*.644,1.672,-.821),(.062,.066,.132),blue)
    for z in (.241,1.606):
        q=V(s*.433,1.617,z)
        box(st,q,(.022,.117,.037),iron)
        box(st,q+.012*u,(.018,.076,.031),nickel)
        bolt(st,q+.022*u+.023*Y,u,.009,.013,rust,6)
    for z in (-1.409,-.784,-.31):
        box(st,(s*.591,2.669,z),(.011,.026,.097),iron)
    for z in (-.051,-1.314):
        box(st,(s*.511,2.638,z),(.081,.046,.277),grey)
    # Fenders and their triangulated support stays.
    for z in [-.895,-1.479]:
        rod(st,(s*.521,1.561,z),(s*.739,1.69,z),.023,blue,6)
        rod(st,(s*.56,1.66,z),(s*.979,1.722,z),.018,blue,6)
    for j in range(8):
        bolt(st,(s*(.22+.061*j),.531,1.361),Z,.018,.019,iron,6)
    for z,y in [(-1.19,.798),(1.19,.502)]:
        back=z<0
        W=.438 if back else .261
        p=V(s*(.825 if back else .788),y,z)
        B=.433 if back else .29
        ring(st,p+u*W*.447,u,B*.986,.007,iron,28,5)
        for k in range(5):
            a=2*pi*k/5
            v=Y*cos(a)+Z*sin(a)
            bolt(st,p+u*W*.58+v*B*.189,u,.022*B,.011,nickel,6)
    # Ray-like dry soil pattern under the cab door, sills and rear mud flaps.
    for j in range(3):
        for i in range(47):
            t=rng.random()
            if j==0:
                q=V(s*.593,1.117+.206*t*t,-.268+.319*rng.random())
                a=Z*.008; b=Y*.017
            elif j==1:
                q=V(s*(.635+.459*rng.random()),.822+.268*t*t,-2.102)
                a=X*.014;b=Y*.026
            else:
                h=.939+.334*t*t
                q=V(s*1.118,h,-.252-(h-.939)*(.185 if h<1.143 else .36))
                a=Z*.011;b=Y*.029
            a=a*rng.uniform(.36,1.3);b=b*rng.uniform(.19,1.1)
            cap(rub,[q-a,q+.55*a-.28*b,q+b],rng.choice(['6b5b4c','776452','69563f','8c7657']))
# Colour-coded hydraulic couplers, safety clips and red reflectors.
for s in [-1,1]:
    for j in range(2):
        q=V(s*(.207+j*.101),1.284,-1.738)
        bolt(st,q,-Z,.041,.069,iron,8)
        bolt(st,q-.063*Z,-Z,.03,.042,nickel,8)
        bolt(pa,q-.099*Z,-Z,.027,.02,red if j else blue,8)
        tube(trim,[q-.108*Z,q-.094*Z-.085*Y,q-.054*Z-.075*Y,q-.06*Z],.008,coal,5)
    box(lens,(s*.9,1.216,-2.047),(.179,.039,.037),'b43321')
# Woven grille insert and highlights on headlight glass.
for s in [-1,1]:
    for k in range(7):
        x=(k-3)*.024
        h=sqrt(.093**2-x*x)
        tube(lens,[V(s*.578+x,1.082+v*h,1.724-.011*v*v-.006*abs(x)/.073) for v in [-1,0,1]],.0024,'b5ad9b',4)
    for j in range(5):
        x=s*(.058*j+.04)
        box(st,(x,1.252,1.84),(.006,.601,.011),'726e62')
# Store materials once and batch all components by moving node and material.
doc={'asset':{'version':'2.0','generator':'Terrikon Rosa farm tractor'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':materials,'accessors':[],'bufferViews':[]}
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
    for m,(v,f,col,uv) in geo.items():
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
        if uv:
            attrs['TEXCOORD_0']=acc(np.asarray(uv)[used],'f','VEC2')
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
doc['images']=[];doc['textures']=[]
for idx,(name,tex) in enumerate(textures):
    while len(buf)%4:buf.append(0)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(buf),'byteLength':len(tex)})
    doc['images'].append({'name':name,'mimeType':'image/jpeg','bufferView':len(doc['bufferViews'])-1})
    doc['textures'].append({'source':idx})
    buf.extend(tex)
while len(buf)%4:buf.append(0)
doc['buffers']=[{'byteLength':len(buf)}]
metadata=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
metadata+=b' '*(-len(metadata)%4)
with open('tractor.glb','wb') as out:
    out.write(struct.pack('<4sIIII',b'glTF',2,28+len(buf)+len(metadata),len(metadata),0x4e4f534a))
    out.write(metadata);out.write(struct.pack('<II',len(buf),0x004e4942));out.write(buf)
print(verts,'vertices',faces,'triangles',calls,'primitives')
print(np.min(coords,axis=0),np.max(coords,axis=0),np.ptp(coords,axis=0))
