"""Generate order-synchronous PCM loops for Terrikon. Python, numpy, scipy,
ffmpeg. Pass a directory with the two licensed Freesound MP3 previews
(187871.audio and 629324.audio) and an output folder. See dist/assets/audio.txt.
"""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
import sys,subprocess
from hashlib import sha256
src,out=map(Path,sys.argv[1:3])
sr=48000
rng=np.random.default_rng(718)
def source(id,expected):
    f=src/(str(id)+'.audio')
    assert sha256(f.read_bytes()).hexdigest()==expected,'different preview file'
    return np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(f),'-ac','1','-ar',str(sr),'-f','f32le','-']),dtype=np.float32)
def rms(x):return np.sqrt(np.mean(x*x))
def norm(x):return x/rms(x)
def bp(x,l,h):return signal.sosfiltfilt(signal.butter(3,[l,h],fs=sr,btype='bandpass',output='sos'),x)
def pcm(name,x,level=.139):
    x=np.tanh(level*norm(x))
    write(out/(name+'.wav'),sr,(x*32760).astype('<i2'))
    print(name,len(x)/sr,'rms',round(rms(x),4),'peak',round(abs(x).max(),4))
raw=source(187871,'f2cddad077750c3d7e0fe68efc02eb2a13aa5e92b7746176cf36aa93894281ee')
# Use the phase of the main combustion order as a tachometer. Remove the
# pitch sweep from moving parts of the take before mapping to the simulation.
def orders(start,end,hz):
    ix=np.arange(round(start*sr),round(end*sr))
    analytic=signal.hilbert(bp(raw,hz*.83,hz*1.17)[ix])
    phase=np.unwrap(np.angle(analytic))/(2*np.pi)
    phase=signal.savgol_filter(phase,1891,2)
    assert np.all(np.diff(phase)>0)
    # One period per power stroke. Align to a common 0 phase for all blends.
    pts=np.arange(np.ceil(phase[0]),np.floor(phase[-1]),1/512)
    data=np.interp(pts,phase,bp(raw,24,8900)[ix])
    return data.reshape(-1,512)
idle=orders(4.08,5.79,36)
low=orders(20.13,20.87,57)
mid=orders(17.63,18.015,81)
intake=orders(6.96,7.77,61)
def render(label,rpm,bank,glow,push):
    # Overlap moving 8-stroke grains grouped into full combustion cycles.
    # This retains the irregular ticking of the original engine.
    freq=rpm/30
    cycles=round(freq*2.4)
    assert cycles%4==0
    size=round(sr*2.4)
    x=np.zeros(cycles*512)
    for i in range(0,cycles,4):
        k=4*rng.integers(0,(len(bank)-8)//4+1)
        ix=(i*512+np.arange(4096))%len(x)
        x[ix]+=bank[k:k+8].flatten()*np.hanning(4096)
    x=signal.resample(x,size)
    # Keep the lower orders in phase across bands. Above the highest
    # recorded revs, derive the harmonics and resonances from the load take.
    mag=np.fft.rfft(x)
    f=np.fft.rfftfreq(size,1/sr)
    def resonator(lo,hi):
        return 1/(1+(lo/np.maximum(f,.25))**6)/(1+(f/hi)**6)
    def band(lo,hi):
        return norm(np.fft.irfft(mag*resonator(lo,hi),size))
    phase=np.arange(size)*2*np.pi*cycles/size
    core=.39*np.cos(phase)+.098*np.cos(phase*.5-.3)+.038*np.cos(phase*1.25)
    bed=.65*band(.59*freq,1.42*freq)+.47*band(1.71*freq,5*freq)
    body=band(190,730)*.25+band(580,1510)*.131
    air=band(1320,5200)*glow+band(4080,6850)*.036
    pulse=np.cos(phase-.85)+.43*np.cos(2*phase-.79)+.27*np.cos(3*phase-1.42)
    growl=np.tanh(1.43*(.52*bed+.37*pulse+body))
    # Broadband excitation of the inlet tract with uneven pulse pressure.
    dry=rng.normal(size=size)
    shaped=np.fft.irfft(np.fft.rfft(dry)*(resonator(210,685)+.29*resonator(620,1720)),size)
    rush=norm(shaped)*(.75+.23*pulse)
    pcm(label,.85*bed+core+body+air+push*(.64*growl+.26*rush))
render('slow',900,idle,.24,0.)
render('pull',1800,low,.20,.13)
render('motor',2400,mid,.135,.38)
render('upper',3600,mid,.115,.74)
render('full',5100,mid,.104,1.)
render('inlet',2400,intake,.261,.77)
shift=source(629324,'0105e080c9f1195ce6b0bdff2d2b9f0ff3447e2f1751f21d8eb127cc08aea804')
click=bp(shift,70,3800)[int(sr*.153):int(sr*.54)]
pcm('gear',click*signal.windows.tukey(len(click),.22),.116)
