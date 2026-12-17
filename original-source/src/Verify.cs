using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading;
using P=System.IntPtr;

// Verify the ISO BMFF sample tables with no codec dependencies, then use a
// separate Media Foundation source reader to decode the movie all the way through.
unsafe partial class Film{
    struct Atom {
        public string type;public long body,end;
        public Atom(string code,long a,long b){type=code;body=a;end=b;}
    }
    static long Number(Stream s,long pos,int length=4){
        s.Position=pos;
        long val=0;
        while(length-->0){
            int b=s.ReadByte();
            if(b<0)throw new EndOfStreamException();
            val=(val<<8)|((byte)b);
        }
        return val;
    }
    static string Id(Stream s,long pos){
        byte[] bytes=new byte[4];s.Position=pos;
        if(s.Read(bytes,0,4)!=4)throw new EndOfStreamException();
        return Encoding.ASCII.GetString(bytes);
    }
    static void Require(bool yes,string label){
        if(!yes)throw new InvalidDataException("Movie check failed. "+label);
    }
    static IEnumerable<Atom> Children(Stream s,Atom item){
        for(long i=item.body;i+8<=item.end;){
            long n=Number(s,i),start=i+8;
            string type=Id(s,i+4);
            if(n==1){n=Number(s,i+8,8);start+=8;}
            if(n==0)n=item.end-i;
            Require(i+n>=start&&i+n<=item.end,"box "+type);
            yield return new Atom(type,start,i+n);
            i+=n;
        }
    }
    static Atom Find(Stream s,Atom root,string type){
        foreach(Atom a in Children(s,root))if(a.type==type)return a;
        throw new InvalidDataException("Missing "+type);
    }
    static void Tables(string file,int expected,TextWriter report){
        using(Stream s=File.OpenRead(file)){
            Atom root=new Atom("",0,s.Length);
            Atom movie=Find(s,root,"moov");
            Atom media=Find(s,root,"mdat");
            bool picture=false,music=false;
            report.WriteLine("{0}, {1} bytes",Path.GetFileName(file),s.Length);
            foreach(Atom track in Children(s,movie)){
                if(track.type!="trak")continue;
                Atom body=Find(s,track,"mdia");
                Atom header=Find(s,body,"mdhd");
                long version=Number(s,header.body,1);
                long position=header.body+(version==1?20:12);
                long scale=Number(s,position);
                long length=Number(s,position+4,version==1?8:4);
                string handler=Id(s,Find(s,body,"hdlr").body+8);
                Atom table=Find(s,Find(s,body,"minf"),"stbl");
                Atom description=Find(s,table,"stsd");
                long item=description.body+8;
                string codec=Id(s,item+4);
                long count=Number(s,Find(s,table,"stsz").body+8);
                Atom times=Find(s,table,"stts");
                long groups=Number(s,times.body+4);
                long n=0,ticks=0;bool regular=true;
                for(int i=0;i<groups;i++){
                    long run=Number(s,times.body+8+i*8),delta=Number(s,times.body+12+i*8);
                    if(delta*Fps!=scale)regular=false;
                    n+=run;ticks+=delta*run;
                }
                Require(n==count&&ticks==length&&scale>0,"duration in sample tables");
                if(handler=="vide"){
                    long w=Number(s,item+32,2),h=Number(s,item+34,2);
                    report.WriteLine("Video {0} {1}x{2} | {3} samples | {4:F6} s | {5:F6} fps | constant intervals {6}",codec,w,h,n,(double)length/scale,scale*n/(double)length,regular);
                    Require(codec=="avc1"&&w==W&&h==H&&count==expected&&regular,"AVC dimensions, frame count and frame rate");
                    picture=true;
                }
                if(handler=="soun"){
                    long channels=Number(s,item+24,2),rate=Number(s,item+32,2);
                    report.WriteLine("Audio {0} | {1} channels | {2} Hz | {3} packets | {4:F6} s",codec,channels,rate,n,(double)length/scale);
                    Require(codec=="mp4a"&&channels==2&&rate==48000&&Math.Abs((double)length/scale-expected/(double)Fps)<.08,"AAC audio");
                    music=true;
                }
                Atom chunks=Find(s,table,"stco");
                long chunkCount=Number(s,chunks.body+4);
                for(int i=0;i<chunkCount;i++){
                    long offset=Number(s,chunks.body+8+i*4);
                    Require(offset>=media.body&&offset<media.end,"media chunk address");
                }
            }
            Require(picture&&music,"both tracks required");
            report.WriteLine("Container sample tables and chunk addresses passed.");
        }
    }
    [DllImport("mfreadwrite",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int MFCreateSourceReaderFromURL(string file,P opts,out P source);
    delegate int SelectStream(P self,int stream,int select);
    delegate int ConvertType(P self,int stream,P reserved,P format);
    delegate int ReadSample(P self,int stream,int options,out int actual,out int flags,out long when,out P sample);
    delegate int Gather(P self,out P buffer);
    static byte SatByte(int v){return (byte)(v<0?0:v>255?255:v);}
    internal static void Unpack(byte* src,int pitch,int rows,byte[] bgra){
        byte* chroma=src+pitch*rows;
        fixed(byte* dst=bgra){
            byte* q=dst;
            for(int y=0;y<H;y++){
                byte* a=src+y*pitch;byte* b=chroma+(y/2)*pitch;
                for(int x=0;x<W;x+=2){
                    int u=b[x]-128,v=b[x+1]-128;
                    int blue=u*2163,green=-218*u-546*v,red=1836*v;
                    for(int k=0;k<2;k++){
                        int yy=(a[x+k]-16)*1192+512;
                        q[0]=SatByte((yy+blue)>>10);q[1]=SatByte((yy+green)>>10);q[2]=SatByte((yy+red)>>10);q[3]=255;
                        q+=4;
                    }
                }
            }
        }
    }
    static void Decode(string file,bool video,int expected,TextWriter report,Budget budget){
        int selector=video?-4:-3;
        P reader=P.Zero,format=P.Zero;
        bool test=expected!=Journey.Count;
        string label=video?"picture":"sound";
        string prefix=test?"work/test":"review/decoded";
        var files=new List<string>();
        int count=0,repeated=0,black=0,bad=0,maxFrame=0;
        long first=-1,last=-1,audioFrames=0;
        double energy=0,maximum=0,largest=0,minAvg=256,maxAvg=0,noise=0,worst=0;
        long nError=0;
        byte[] prev=new byte[(W/8)*(H/8)],px=new byte[W*H*4],original=new byte[W*H];
        FileStream pack=null;
        try{
            Check(MFCreateSourceReaderFromURL(Path.GetFullPath(file),P.Zero,out reader),"reader");
            Check(Fn<SelectStream>(reader,4)(reader,-2,0),"unselect");
            Check(Fn<SelectStream>(reader,4)(reader,selector,1),"select "+label);
            Check(MFCreateMediaType(out format),"output format");
            Set(format,Major,(video?"73646976":"73647561")+Tail);
            Set(format,Sub,(video?"3231564e":"00000001")+Tail);
            Check(Fn<ConvertType>(reader,7)(reader,selector,P.Zero,format),"decode "+label);
            ReadSample read=Fn<ReadSample>(reader,9);
            for(;;){
                if((count%30)==0)while(!budget.Ready())Thread.Sleep(260);
                long when;int actual,flags;P sample=P.Zero,buffer=P.Zero,bytes;
                Check(read(reader,selector,0,out actual,out flags,out when,out sample),"read "+label);
                if(sample==P.Zero){
                    if((flags&2)!=0)break;
                    Require((flags&1)==0,"stream read event");
                    continue;
                }
                try{
                    Check(Fn<Gather>(sample,41)(sample,out buffer),"buffer");
                    int len=0;
                    Check(Fn<Lock>(buffer,3)(buffer,out bytes,P.Zero,(P)(&len)),"lock decoded data");
                    try{
                        if(first<0)first=when;
                        if(video){
                            Require(len>=W*H*3/2,"decoded size");
                            int pitch=W,rows=len*2/(3*pitch);
                            if(rows!=H&&rows!=1088){
                                pitch=len*2/(3*H);rows=H;
                            }
                            Require(pitch>=W&&rows>=H&&pitch*rows*3/2<=len,"decoded stride");
                            if(count==0)report.WriteLine("Decoder returned NV12 at pitch {0}, {1} allocated lines",pitch,rows);
                            if(count>0&&Math.Abs((when-last)-10000000.0/Fps)>350)bad++;
                            byte* source=(byte*)bytes;
                            string chunk="frames/second-"+(count/60).ToString("00")+".nv12";
                            if(!test&&count%60==0){
                                if(pack!=null)pack.Dispose();
                                pack=File.Exists(chunk)?File.OpenRead(chunk):null;
                            }
                            if(pack!=null){
                                pack.Position=(long)(count%60)*Capture.Bytes;
                                Require(pack.Read(original,0,original.Length)==original.Length,"frame pack");
                            }
                            long sum=0,diff=0,diff2=0;int k=0;
                            for(int y=0;y<H;y+=8)for(int x=0;x<W;x+=8){
                                byte l=source[y*pitch+x];
                                sum+=l;diff+=Math.Abs(l-prev[k]);prev[k++]=l;
                                if(pack!=null){
                                    int error=original[y*W+x]-l;diff2+=error*error;
                                }
                            }
                            if(pack!=null){
                                noise+=diff2;nError+=k;worst=Math.Max(worst,(double)diff2/k);
                            }
                            if(sum<k*19)black++;
                            if(count>0&&diff==0)repeated++;
                            if(count>0&&(double)diff/k>largest){largest=(double)diff/k;maxFrame=count;}
                            minAvg=Math.Min(minAvg,(double)sum/k);maxAvg=Math.Max(maxAvg,(double)sum/k);
                            if(test?count==18:Capture.Stills.ContainsKey(count)||count==expected-1){
                                Unpack(source,pitch,rows,px);
                                string name=prefix+"-"+count.ToString("0000")+".png";Images.Save(px,name);
                                // Keep the terminal picture for inspection, outside the 4 x 4 gallery.
                                if(Capture.Stills.ContainsKey(count))files.Add(name);
                            }
                        }else{
                            short* audio=(short*)bytes;
                            for(int k=0;k<len/2;k++){
                                double value=audio[k]/32768.0;
                                energy+=value*value;maximum=Math.Max(maximum,Math.Abs(value));
                            }
                            audioFrames+=len/4;
                        }
                    }finally{Check(Fn<Simple>(buffer,4)(buffer),"unlock decoded data");}
                    last=when;count++;
                }finally{Native.Drop(ref buffer);Native.Drop(ref sample);}
                if((flags&2)!=0)break;
                if(video&&count%600==0)Console.WriteLine("Decoded "+count+" frames. "+budget.Stats);
            }
        }finally{if(pack!=null)pack.Dispose();Native.Drop(ref format);Native.Drop(ref reader);}
        if(video){
            report.WriteLine("Decoded {0} pictures with timestamps {1:F6} to {2:F6} s",count,first/1e7,last/1e7);
            report.WriteLine("Cadence errors {0}, black frames {1}, repeated frames {2}",bad,black,repeated);
            report.WriteLine("Mean luma range {0:F3} to {1:F3}. Largest adjacent luma change {2:F3}, frame {3}",minAvg,maxAvg,largest,maxFrame);
            if(nError>0)report.WriteLine("Decoded luma PSNR vs frame packs sampled every eighth pixel {0:F2} dB, worst frame {1:F2} dB",10*Math.Log10(255.0*255*nError/noise),10*Math.Log10(255.0*255/worst));
            if(!test&&files.Count==Capture.Stills.Count){
                Images.Sheet("review/verification.png",files.ToArray(),4,480);
                var originals=new List<string>();
                for(int i=0;i<expected;i++)if(Capture.Stills.ContainsKey(i)){
                    string path="Stills/"+Capture.Stills[i]+".png";
                    if(File.Exists(path))originals.Add(path);
                }
                if(originals.Count==files.Count)Images.Sheet("review/flight.png",originals.ToArray(),4,480);
            }
            Require(count==expected&&bad==0&&black==0&&repeated==0,"decoded video cadence and content");
        }else{
            double db=10*Math.Log10(energy/(2*audioFrames));
            report.WriteLine("Decoded {0} stereo samples per channel, {1:F5} s, peak {2:F2} dBFS and RMS {3:F2} dBFS",audioFrames,audioFrames/48000.0,20*Math.Log10(maximum),db);
            Require(Math.Abs(audioFrames-expected*800)<4800&&maximum>.01&&db>-60,"decoded stereo audio");
        }
    }
    public static void Verify(bool test){
        string file=test?"work/codec.mp4":Capture.Master,log=test?"work/codec-test.txt":"work/verify.txt";
        int expected=test?60:Journey.Count;
        using(var report=new StreamWriter(log)){
            report.AutoFlush=true;
            Tables(file,expected,report);
            using(Budget b=new Budget(false)){
                Check(MFStartup(0x20070,0),"verify startup");
                try{Decode(file,true,expected,report,b);Decode(file,false,expected,report,b);}
                finally{MFShutdown();}
            }
            using(SHA256 digest=SHA256.Create())using(FileStream f=File.OpenRead(file))
                report.WriteLine("SHA256 "+BitConverter.ToString(digest.ComputeHash(f)).Replace("-","").ToLowerInvariant());
            report.WriteLine("Passed.");
        }
        Console.WriteLine(File.ReadAllText(log));
    }
}