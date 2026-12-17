using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using P=System.IntPtr;
static class Capture {
    public const int Samples=16,FramesPerChunk=60,Bytes=1920*1080*3/2;
    public const string Master="Above-the-Forgotten-Kingdom.mp4";
    public static readonly Dictionary<int,string> Stills=new Dictionary<int,string>{
        {6,"01-Wind-at-the-ledge"},{199,"02-First-wingbeat"},{383,"03-The-dive"},
        {647,"04-Golden-wake"},{747,"05-The-gate"},{831,"06-Crimson-passage"},{921,"06b-Old-road"},
        {1042,"07-Turning-leaves"},{1260,"08-Falls"},{1456,"09-Basalt-arch"},
        {1642,"10-Ascent"},{1896,"10b-Cloud-sea"},{2036,"11-Into-light"},{2152,"12-Above-the-clouds"},
        {2255,"13-Skyline"},{2578,"14-The-forgotten-kingdom"}
    };
    static string Chunk(int frame){return string.Format("frames/second-{0:D2}.nv12",frame/FramesPerChunk);}
    public static int Next(){
        for(int f=0;f<Journey.Count;f+=FramesPerChunk){
            string p=Chunk(f);
            if(!File.Exists(p))return f;
            long len=new FileInfo(p).Length;
            if(len>FramesPerChunk*Bytes)throw new IOException("Oversized frame pack "+p);
            int n=(int)(len/Bytes);
            if(n<FramesPerChunk)return f+n;
        }
        return Journey.Count;
    }
    public static void Progress(int next,string state){
        string file="RESUME.md";
        string content=File.ReadAllText(file);
        string mark="<!-- live -->",end="<!-- /live -->";
        int i=content.IndexOf(mark),j=content.IndexOf(end);
        if(i<0||j<0)return;
        string note=string.Format("\n\n{0} · {1:u}\n\n{2} / {3} complete. **{4}**. Capture checks every chunk on disk before resuming. The next frame is zero-based.\n\n",state,DateTime.UtcNow,next,Journey.Count,
            next<Journey.Count?"Next frame "+next+", second "+(next/60)+", offset "+(next%60):"All 43 frame packs complete");
        File.WriteAllText("work/next.tmp",content.Substring(0,i+mark.Length)+note+content.Substring(j),new UTF8Encoding(false));
        File.Replace("work/next.tmp",file,null);
    }
    public static void Preview(string[] args){
        Land ground=new Land();
        int samples=int.Parse(args[2]);
        using(Budget b=new Budget(false))using(Painter p=new Painter(P.Zero,ground,true)){
            byte[] pixels=new byte[1920*1080*4];List<string> files=new List<string>();
            for(int i=3;i<args.Length;i++){
                int f=(int)Math.Round(double.Parse(args[i])*60);
                var watch=Stopwatch.StartNew();p.RenderFrame(b,f,samples,pixels);
                string file="review/"+args[1]+"-"+f.ToString("0000")+".png";Images.Save(pixels,file);files.Add(file);
                Console.WriteLine("{0} in {1:F2}s. {2}",file,watch.Elapsed.TotalSeconds,b.Stats);
            }
            if(files.Count==16)Images.Sheet("review/"+args[1]+".png",files.ToArray(),4,480);
            else if(files.Count>1)Images.Sheet("review/"+args[1]+".png",files.ToArray(),files.Count<6?2:3,576);
        }
    }
    static void MemoryHeadroom(){
        while(Budget.Free()<6.18f){
            Console.WriteLine("Delaying capture for more system memory.");Thread.Sleep(12000);
        }
    }
    public static void Render(string[] args){
        int frame=Next(),end=Journey.Count;
        if(args.Length>1)end=Math.Min(Journey.Count,frame+int.Parse(args[1]));
        if(frame>=end){Console.WriteLine("No outstanding frames.");return;}
        MemoryHeadroom();
        string stamp="Rendering native 1920×1080 at 60 fps with "+Samples+" temporal samples";
        Progress(frame,stamp);
        Land ground=new Land();
        using(Budget b=new Budget(false))using(Painter p=new Painter(P.Zero,ground,true)){
            byte[] px=new byte[1920*1080*4],uv=new byte[Bytes];
            while(frame<end){
                int stop=Math.Min(end,(frame/FramesPerChunk+1)*FramesPerChunk);
                string path=Chunk(frame);
                using(FileStream stream=new FileStream(path,FileMode.OpenOrCreate,FileAccess.Write,FileShare.Read)){
                    long start=Bytes*(frame%FramesPerChunk);
                    if(stream.Length<start)throw new IOException("Bad resume offset");
                    if(stream.Length>start)stream.SetLength(start);
                    stream.Seek(start,SeekOrigin.Begin);
                    while(frame<stop){
                        if(File.Exists("work/pause.capture")){
                            Progress(frame,"Paused between frames");return;
                        }
                        var watch=Stopwatch.StartNew();
                        p.RenderFrame(b,frame,Samples,px);
                        if(Stills.ContainsKey(frame))Images.Save(px,"Stills/"+Stills[frame]+".png");
                        Film.Pack(px,uv);stream.Write(uv,0,Bytes);stream.Flush(true);
                        frame++;Progress(frame,stamp);
                        if(frame%6==0||frame==stop){
                            string log=string.Format("{0:u} | {1}/{2} | {3:F2}s | {4}",DateTime.UtcNow,frame,Journey.Count,watch.Elapsed.TotalSeconds,b.Stats);
                            Console.WriteLine(log);File.AppendAllText("work/render.log",log+Environment.NewLine);
                        }
                    }
                }
                Thread.Sleep(420);
            }
        }
        Progress(frame,frame==Journey.Count?"Captured. Ready to encode":"Checkpoint saved");
    }
    public static void Encode(){
        if(Next()!=Journey.Count)throw new Exception("Incomplete capture. Next "+Next());
        string partial="work/mastering.mp4";
        byte[] pcm=File.ReadAllBytes("data/Journey.wav");
        if(pcm.Length!=3200*Journey.Count+44)throw new Exception("Score duration mismatch");
        byte[] data=new byte[Bytes];
        Progress(Journey.Count,"Encoding H.264 and AAC");
        MemoryHeadroom();
        using(Budget monitor=new Budget(false))
        using(Film movie=new Film(partial)){
            for(int i=0;i<Journey.Count;i+=FramesPerChunk){
                using(FileStream f=File.OpenRead(Chunk(i))){
                    for(int k=0;k<FramesPerChunk;k++){
                        if((k%12)==0)while(!monitor.Ready())Thread.Sleep(240);
                        int read=f.Read(data,0,data.Length);
                        if(read!=data.Length)throw new EndOfStreamException();
                        movie.Frame(i+k,data,pcm,44+3200*(i+k));
                    }
                }
                Console.WriteLine("Encoded through frame "+(i+FramesPerChunk-1)+". "+monitor.Stats);
            }
        }
        if(File.Exists(Master))File.Replace(partial,Master,null);else File.Move(partial,Master);
        Progress(Journey.Count,"Encoded. Verify movie and audio");
    }
}