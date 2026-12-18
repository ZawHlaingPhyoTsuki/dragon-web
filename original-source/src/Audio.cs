using System;
using System.IO;
using System.Threading;
using System.Runtime.InteropServices;
using P=System.IntPtr;

// Per-application 48 kHz streaming mixer. No system volume or device changes.
sealed class Audio:IDisposable{
    const int Frames=960,SlotCount=4;
    [StructLayout(LayoutKind.Sequential,Pack=2)]struct Format{
        public ushort format,channels;public uint samples,rate;public ushort block,bits,extra;
    }
    [StructLayout(LayoutKind.Sequential)]struct Header{
        public P data;public int length,written;public P user;public int flags,loops;public P next,reserved;
    }
    [DllImport("winmm")]static extern int waveOutOpen(out P handle,uint dev,ref Format f,P cb,P data,int flags);
    [DllImport("winmm")]static extern int waveOutPrepareHeader(P device,P header,int size);
    [DllImport("winmm")]static extern int waveOutUnprepareHeader(P device,P header,int size);
    [DllImport("winmm")]static extern int waveOutWrite(P device,P header,int size);
    [DllImport("winmm")]static extern int waveOutReset(P device);
    [DllImport("winmm")]static extern int waveOutClose(P device);
    static int headerSize=Marshal.SizeOf(typeof(Header));
    P device;
    P[] headers=new P[SlotCount],samples=new P[SlotCount];
    short[] music,film,mix=new short[Frames*2];
    volatile bool quit;
    Thread worker;
    Rand noise=new Rand(146);
    struct Sound{
        public Flight.State state;public float speed,flap,phase,cinematic,stream,forest;public bool silent;public int bell;public float near,turn,age;
    }
    readonly object mutex=new object();
    Sound request;
    float volume,wind,water,flutter,l1,l2,h1,h2,h3,thunder;
    int cursor,air,chime=-1,ringFrame;float skim,bend;Flight.State mode;
    static short[] Load(string name){
        if(!File.Exists(name))return null;
        byte[] data=File.ReadAllBytes(name);if(data.Length!=44+Score.Length*4)return null;
        short[] samples=new short[Score.Length*2];Buffer.BlockCopy(data,44,samples,0,data.Length-44);return samples;
    }
    public Audio(bool virtualOutput=false){
        music=Load("data/Music.wav");film=Load("data/Journey.wav");
        if(virtualOutput)return;
        Format f=new Format{format=1,channels=2,samples=Score.Rate,rate=Score.Rate*4,block=4,bits=16};
        if(waveOutOpen(out device,uint.MaxValue,ref f,P.Zero,P.Zero,0)!=0){device=P.Zero;return;}
        for(int i=0;i<SlotCount;i++){
            samples[i]=Marshal.AllocHGlobal(Frames*4);
            headers[i]=Marshal.AllocHGlobal(headerSize);
            Marshal.StructureToPtr(new Header{data=samples[i],length=Frames*4},headers[i],false);
            if(waveOutPrepareHeader(device,headers[i],headerSize)!=0){Dispose();return;}
        }
        worker=new Thread(Loop);worker.IsBackground=true;worker.Start();
    }
    public void Update(Flight f,bool muted){
        Pose a=f.pose;
        float y=M.S(65,11,a.p.y);
        float falls=M.Window(910,972,1514,1644,a.p.z)*M.S(131,34,M.Abs(a.p.x))*y;
        float forest=M.Window(529,636,907,983,a.p.z)*M.S(193,27,M.Abs(a.p.x))*y;
        Sound s=new Sound{state=f.mode,speed=M.Sat(a.speed/86),flap=a.flap,phase=a.phase,
            cinematic=f.cinematic,stream=falls,forest=forest,silent=muted||f.paused,bell=f.bell,age=f.bellTime,near=f.Skimming,turn=a.bank};
        lock(mutex)request=s;
    }
    public short[] Advance(){
        Sound s;lock(mutex)s=request;
        bool transition=mode!=s.state;
        if(transition){
            if(s.state==Flight.State.Perched||s.state==Flight.State.Guided)cursor=0;
            if(s.state==Flight.State.Leap)cursor=Score.Rate*2;
            mode=s.state;
        }
        bool auto=mode==Flight.State.Guided&&film!=null;
        int seek=(int)(s.cinematic*Score.Rate)+Frames;
        if(auto&&Math.Abs(cursor-seek)>Score.Rate*.174f){
            cursor=Math.Min(Score.Length-Frames,Math.Max(0,seek));
            transition=true;
        }
        if(chime!=s.bell){
            chime=s.bell;
            ringFrame=(int)(M.Min(3,s.age)*Score.Rate);
        }
        float leftCorrection=0,rightCorrection=0;
        bool perch=mode==Flight.State.Perched;
        float wave=s.flap*M.Pow(M.Sat(-M.Cos(s.phase-.32f)),3);
        for(int i=0;i<Frames;i++){
            volume+=.0024f*((s.silent?0:1)-volume);
            wind+=.00017f*(s.speed-wind);water+=.00016f*(s.stream-water);
            flutter+=.00029f*(wave-flutter);
            float n1=noise.F()*2-1,n2=noise.F()*2-1;
            l1+=.011f*(n1-l1);l2+=.011f*(n2-l2);h1+=.193f*(n1-h1);h2+=.221f*(n2-h2);h3+=.737f*(n1-h3);
            thunder+=.0025f*(l1-l2-thunder);
            float rustle=s.forest*(.46f+.53f*M.Sin(air*.001299f));
            float a=.13f+.37f*wind+1.12f*flutter;
            float b=.013f+.039f*wind+.17f*flutter+.122f*water+.013f*rustle;
            float stereo=(.04f+.13f*flutter)*thunder+.013f*h3*(rustle+water);
            float l=l1*a+h1*b+stereo,r=l2*a+h2*b+stereo;
            if(auto){
                l=film[cursor*2]/32768f;r=film[cursor*2+1]/32768f;
            }else if(!perch&&music!=null){
                l+=music[cursor*2]/32768f*.812f;
                r+=music[cursor*2+1]/32768f*.812f;
            }else if(perch){
                float t=(air%672000)/48000f;
                float x=t%7;
                float bell=M.Sin(6.28318f*587.33f*x)+.43f*M.Sin(6.28318f*1175.12f*x);
                float perchBell=bell*M.S(0,.018f,x)*M.Bell(x/1.93f)*.025f;
                float bass=.041f*M.Sin(6.28318f*73.416f*t)*M.S(0,.71f,t)*M.S(14,12.5f,t);
                l+=bass+perchBell;r+=bass+perchBell*.66f;
            }
            if(!auto&&!perch){
                skim+=.00028f*(s.near*s.speed-skim);
                bend+=.00021f*(s.turn-bend);
                float rush=(.21f*(l1-l2)+.056f*(h1+h2)+.031f*h3)*skim;
                l+=rush*(1+.475f*bend);r+=rush*(1-.475f*bend);
                if(chime>=0&&ringFrame<Score.Rate*2.7f){
                    float t=ringFrame/(float)Score.Rate;
                    float clear=Score.Bell(chime,t);
                    float reply=Score.Bell(chime,t-.162f)*.285f;
                    float pan=chime%2==0?.68f:1.23f;
                    l+=pan*clear+(2-pan)*reply;r+=(2-pan)*clear+pan*reply;
                    if(!s.silent)ringFrame++;
                }
            }
            // Match the last stereo sample on a change of source and let
            // the correction decay within this block. This removes the
            // digital click on launch, reset and guided-flight takeover.
            l*=volume;r*=volume;
            if(i==0&&transition){
                leftCorrection=mix[mix.Length-2]/32767f-l;
                rightCorrection=mix[mix.Length-1]/32767f-r;
            }
            mix[i*2]=(short)(32767*M.Limit(l+leftCorrection,-.967f,.967f));
            mix[i*2+1]=(short)(32767*M.Limit(r+rightCorrection,-.967f,.967f));
            leftCorrection*=.9902f;rightCorrection*=.9902f;
            if(!s.silent){if(++cursor>=Score.Length)cursor=0;air=(air+1)%672000;}
        }
        return mix;
    }
    void Loop(){
        int index=0;
        while(!quit){
            P h=headers[index];
            if((Marshal.ReadInt32(h,24)&16)!=0){Thread.Sleep(4);continue;}
            Advance();Marshal.Copy(mix,0,samples[index],mix.Length);
            if(waveOutWrite(device,h,headerSize)!=0)return;
            index=(index+1)%SlotCount;
        }
    }
    public void Dispose(){
        quit=true;if(worker!=null)worker.Join();
        if(device!=P.Zero){
            waveOutReset(device);
            for(int i=0;i<SlotCount;i++)if(headers[i]!=P.Zero){
                waveOutUnprepareHeader(device,headers[i],headerSize);
                Marshal.FreeHGlobal(headers[i]);Marshal.FreeHGlobal(samples[i]);headers[i]=P.Zero;
            }
            waveOutClose(device);device=P.Zero;
        }
    }
}