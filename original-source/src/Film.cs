using System;
using System.IO;
using System.Runtime.InteropServices;
using P=System.IntPtr;

// Native offline AVC/AAC mastering. Input is packed top-down BGRA, 48 kHz stereo PCM.
unsafe partial class Film : IDisposable {
    const int W=1920,H=1080,Fps=60;
    [DllImport("mfplat")] static extern int MFStartup(int version,int flags);
    [DllImport("mfplat")] static extern int MFShutdown();
    [DllImport("mfplat")] static extern int MFCreateMediaType(out P media);
    [DllImport("mfplat")] static extern int MFCreateAttributes(out P attributes,int size);
    [DllImport("mfplat")] static extern int MFCreateSample(out P sample);
    [DllImport("mfplat")] static extern int MFCreateMemoryBuffer(int length,out P buffer);
    [DllImport("mfreadwrite",CharSet=CharSet.Unicode,ExactSpelling=true)] static extern int MFCreateSinkWriterFromURL(string path,P stream,P attrib,out P writer);
    delegate int SetGuid(P self,ref Guid key,ref Guid value);
    delegate int SetVal(P self,ref Guid key,long value);
    delegate int Add(P self,P media,out int index);
    delegate int Input(P self,int index,P media,P options);
    delegate int Simple(P self);
    delegate int Value(P self,long val);
    delegate int BufferOp(P self,P buffer);
    delegate int Lock(P self,out P data,P max,P len);
    delegate int Write(P self,int index,P sample);

    static T Fn<T>(P obj,int id) where T:class{return Native.Proc<T>(obj,id);}
    static void Check(int hr,string part){Native.Check(hr,"Film "+part);}
    static void Set(P obj,string key,string val){
        Guid k=new Guid(key),v=new Guid(val);
        Check(Fn<SetGuid>(obj,24)(obj,ref k,ref v),"media GUID");
    }
    static void Set(P obj,string key,int a,int b=-1){
        Guid k=new Guid(key);
        Check(Fn<SetVal>(obj,b<0?21:22)(obj,ref k,b<0?a:((long)a<<32)|((uint)b)),"media value");
    }
    const string Tail="-0000-0010-8000-00aa00389b71",Major="48eba18e-f8c9-4687-bf11-0a74c9f96a8f",Sub="f7e34c9a-42e8-4714-b74b-cb29d72c35e5";
    static P Video(bool encoded){
        P v;Check(MFCreateMediaType(out v),"video");
        Set(v,Major,"73646976"+Tail);
        Set(v,Sub,(encoded?"34363248":"3231564e")+Tail);
        Set(v,"1652c33d-d6b2-4012-b834-72030849a37d",W,H);
        Set(v,"c459a2e8-3d2c-4e44-b132-fee5156c7bb0",Fps,1);
        Set(v,"c6376a1e-8d0a-4027-be45-6d9a0ad39bb6",1,1);
        Set(v,"e2724bb8-e676-4806-b4b2-a8d6efb44ccd",2);
        Set(v,"3e23d450-2c75-4d25-a00e-b91670d12327",1);
        Set(v,"c21b8ee5-b956-4071-8daf-325edf5cab11",2);
        if(encoded){
            Set(v,"20332624-fb0d-4d9e-bd0d-cbf6786c102e",150000000);
            Set(v,"ad76a80b-2d5c-4e0b-b375-64e520137036",100);
            Set(v,"96f66574-11c5-4015-8666-bff516436da7",50);
        }
        return v;
    }
    static P Audio(bool encoded){
        P a;Check(MFCreateMediaType(out a),"audio");
        Set(a,Major,"73647561"+Tail);
        Set(a,Sub,(encoded?"00001610":"00000001")+Tail);
        Set(a,"37e48bf5-645e-4c5b-89de-ada9e29b696a",2);
        Set(a,"5faeeae7-0290-4c31-9e8a-c534f68d9dba",48000);
        Set(a,"f2deb57f-40fa-4764-aa33-ed4f2d1ff669",16);
        Set(a,"1aab75c8-cfef-451c-ab95-ac034b8e1731",encoded?24000:192000);
        Set(a,"322de230-9eeb-43bd-ab7a-ff412251541d",encoded?1:4);
        return a;
    }
    P sink; int video,audio;
    public Film(string path){
        Check(MFStartup(0x20070,0),"startup");
        P opts; Check(MFCreateAttributes(out opts,2),"settings");
        Set(opts,"08b845d8-2b74-4afe-9d53-be16d2d5ae4f",0);
        Check(MFCreateSinkWriterFromURL(Path.GetFullPath(path),P.Zero,opts,out sink),"writer");
        Native.Drop(ref opts);
        P v=Video(true),a=Audio(true);
        Check(Fn<Add>(sink,3)(sink,v,out video),"add picture");
        Check(Fn<Add>(sink,3)(sink,a,out audio),"add sound");
        Native.Drop(ref v);Native.Drop(ref a);
        v=Video(false);a=Audio(false);
        Check(Fn<Input>(sink,4)(sink,video,v,P.Zero),"NV12 input");
        Check(Fn<Input>(sink,4)(sink,audio,a,P.Zero),"PCM input");
        Native.Drop(ref v);Native.Drop(ref a);
        Check(Fn<Simple>(sink,5)(sink),"begin");
    }
    // Rec.709 limited range, centred 2x2 chroma.
    public static void Pack(byte[] bgra,byte[] nv12){
        fixed(byte* src=bgra)fixed(byte* dst=nv12)Convert420(src,dst);
    }
    static void Convert420(byte* src,byte* dest){
        byte* uv=dest+W*H;
        for(int j=0;j<H;j+=2){
            for(int i=0;i<W;i+=2){
                int r=0,g=0,b=0;
                for(int k=0;k<2;k++){
                    byte* q=src+k*W*4;
                    dest[k*W]=(byte)(16+((187*q[2]+629*q[1]+63*q[0]+512)>>10));
                    dest[k*W+1]=(byte)(16+((187*q[6]+629*q[5]+63*q[4]+512)>>10));
                    r+=q[2]+q[6];g+=q[1]+q[5];b+=q[0]+q[4];
                }
                uv[0]=(byte)(128+((-26*r-86*g+112*b+512)>>10));
                uv[1]=(byte)(128+((112*r-102*g-10*b+512)>>10));
                uv+=2;src+=8;dest+=2;
            }
            src+=W*4;dest+=W;
        }
    }
    void Submit(int stream,byte[] bytes,int offset,int n,int frame){
        P buf,sample,data;
        Check(MFCreateMemoryBuffer(n,out buf),"alloc");
        Check(Fn<Lock>(buf,3)(buf,out data,P.Zero,P.Zero),"lock");
        if(stream==video&&bytes.Length==W*H*4){
            fixed(byte* p=bytes) Convert420(p,(byte*)data);
        }else Marshal.Copy(bytes,offset,data,n);
        Check(Fn<Simple>(buf,4)(buf),"unlock");
        Check(Fn<Value>(buf,6)(buf,n),"buffer length");
        Check(MFCreateSample(out sample),"sample");
        Check(Fn<BufferOp>(sample,42)(sample,buf),"add buffer");
        long time=frame*10000000L/Fps;
        Check(Fn<Value>(sample,36)(sample,time),"time");
        Check(Fn<Value>(sample,38)(sample,(frame+1)*10000000L/Fps-time),"duration");
        Check(Fn<Write>(sink,6)(sink,stream,sample),"write");
        Native.Drop(ref sample);Native.Drop(ref buf);
    }
    public void Frame(int frame,byte[] bgra,byte[] pcm,int offset){
        Submit(video,bgra,0,W*H*3/2,frame);
        Submit(audio,pcm,offset,3200,frame);
    }
    public void Dispose(){
        if(sink!=P.Zero){
            int h=Fn<Simple>(sink,11)(sink);Native.Drop(ref sink);MFShutdown();Check(h,"finish");
        }
    }
    public static void Test(){
        byte[] pixels=new byte[W*H*4],pcm=new byte[3200];
        using(Film f=new Film(@"work\codec.mp4")){
            for(int j=0;j<60;j++){
                for(int k=0;k<800;k++){
                    short s=(short)(2500*Math.Sin((k+800*j)*Math.PI*2*440/48000));
                    pcm[k*4]=pcm[k*4+2]=(byte)s;pcm[k*4+1]=pcm[k*4+3]=(byte)(s>>8);
                }
                for(int y=0;y<H;y++)for(int x=0;x<W;x++){
                    int k=(y*W+x)*4;
                    pixels[k]=(byte)(x/8);pixels[k+1]=(byte)(y/5);pixels[k+2]=(byte)(Math.Abs(x-32*j)<20?255:0);
                }
                f.Frame(j,pixels,pcm,0);
            }
        }
    }
}