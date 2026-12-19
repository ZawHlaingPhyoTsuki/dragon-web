using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using P=System.IntPtr;

// Machine-wide load monitor. Never touch clock, fan, driver or system settings.
sealed class Budget:IDisposable {
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhOpenQueryW(string source,P user,out P q);
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhAddEnglishCounterW(P q,string name,P user,out P c);
    [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(P q);
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhGetFormattedCounterArrayW(P c,uint format,ref int bytes,ref int count,P buffer);
    [DllImport("pdh.dll")] static extern uint PdhCloseQuery(P q);
    [DllImport("kernel32")] static extern bool GlobalMemoryStatusEx([In,Out] long[] status);
    [StructLayout(LayoutKind.Sequential)] struct Item {public P name;public int status;public double val;}
    [DllImport("kernel32",CharSet=CharSet.Unicode)]static extern P CreateWaitableTimerExW(P security,string name,uint flags,uint rights);
    [DllImport("kernel32")]static extern bool SetWaitableTimer(P handle,ref long ticks,int amount,P cb,P arg,bool resume);
    [DllImport("kernel32")]static extern uint WaitForSingleObject(P handle,uint ms);
    [DllImport("kernel32")]static extern bool CloseHandle(P handle);
    P query,util,mem,timer;
    void Idle(double seconds){
        if(seconds<=.000075){Thread.SpinWait(96);return;}
        if(timer!=P.Zero){
            long ticks=-(long)(seconds*10000000);
            if(SetWaitableTimer(timer,ref ticks,0,P.Zero,P.Zero,false)){WaitForSingleObject(timer,100);return;}
        }
        Thread.Sleep(Math.Max(1,(int)(seconds*1000)));
    }
    readonly string tag="pid_"+Process.GetCurrentProcess().Id+"_";
    volatile float all,own,vram,free,external;
    double sampledAt;
    volatile int tick;
    internal static bool Measuring,Offline;
    internal static float Ceiling=54;
    volatile bool stopped;
    volatile string error;
    Thread worker; StreamWriter log;
    readonly Stopwatch clock=Stopwatch.StartNew();
    readonly bool live;
    public static float Free(){
        long[] d=new long[8];d[0]=64;
        if(!GlobalMemoryStatusEx(d))throw new Exception("Cannot measure available RAM");
        return d[2]/1073741824f;
    }
    static void Ok(uint v){if(v!=0)throw new Exception("Performance counter "+v.ToString("x8"));}
    public Budget(bool play){
        live=play;timer=CreateWaitableTimerExW(P.Zero,null,2,0x1F0003);
        Ok(PdhOpenQueryW(null,P.Zero,out query));
        Ok(PdhAddEnglishCounterW(query,@"\GPU Engine(*)\Utilization Percentage",P.Zero,out util));
        Ok(PdhAddEnglishCounterW(query,@"\GPU Process Memory(*)\Dedicated Usage",P.Zero,out mem));
        Ok(PdhCollectQueryData(query));
        log=new StreamWriter("work/gpu.csv",true);
        log.AutoFlush=true;
        log.WriteLine("# "+DateTime.UtcNow.ToString("u")+" UTC, seconds, total3D%, own3D%, own VRAM GiB, free RAM GiB");
        Thread.Sleep(650); Measure();
        worker=new Thread(MonitorLoop);worker.IsBackground=true;worker.Start();
    }
    double Read(P counter,out double mine){
        int n=0,bytes=0;mine=0;
        uint fmt=0x200;
        uint h=PdhGetFormattedCounterArrayW(counter,fmt,ref bytes,ref n,P.Zero);
        if(bytes<=0){Console.WriteLine("Read - "+(counter==util?"GPU":"memory")+" "+h.ToString("x")+" bytes "+bytes+" n "+n);Ok(h);return 0;}
        int capacity=bytes+65536;bytes=capacity;
        P buf=Marshal.AllocHGlobal(capacity);
        try{
            uint result=PdhGetFormattedCounterArrayW(counter,fmt,ref bytes,ref n,buf);
            if(result!=0)Console.WriteLine("Read 2 "+(counter==util?"GPU":"memory")+" "+h.ToString("x")+" "+result.ToString("x")+" bytes "+bytes+" n "+n);
            Ok(result);
            double sum=0;
            for(int i=0;i<n;i++){
                Item s=(Item)Marshal.PtrToStructure(buf+i*24,typeof(Item));
                if(s.status>1||s.val<=0||Double.IsNaN(s.val))continue;
                string name=Marshal.PtrToStringUni(s.name);
                if(counter==util&&name.IndexOf("engtype_3D",StringComparison.OrdinalIgnoreCase)<0)continue;
                if(name.StartsWith(tag,StringComparison.OrdinalIgnoreCase))mine+=s.val;
                sum+=s.val;
            }
            return sum;
        } finally{Marshal.FreeHGlobal(buf);}
    }
    void Sample(){
        double me,m;double total=Read(util,out me);Read(mem,out m);
        all=(float)total; own=(float)me;vram=(float)(m/1073741824);free=Free();
        // Track bursts from other renderers. Yield immediately when the load
        // rises, then return spare capacity gradually as the other job eases.
        double now=clock.Elapsed.TotalSeconds;
        external=Math.Max(Math.Max(0,all-own),external-(float)(now-sampledAt)*(live?7.9f:.93f));
        sampledAt=now;tick++;
        log.WriteLine("{0:u},{1:F3},{2:F2},{3:F2},{4:F2},{5:F2}",DateTime.UtcNow,clock.Elapsed.TotalSeconds,all,own,vram,free);
    }
    void Measure(){
        for(int retry=0;;retry++){
            try{Ok(PdhCollectQueryData(query));Sample();return;}
            catch(Exception){
                all=100;
                if(retry>9)throw;
                Thread.Sleep(290);
            }
        }
    }
    void MonitorLoop(){
        try{while(!stopped){Thread.Sleep(294);if(!stopped)Measure();}}
        catch(Exception e){error=e.ToString();}
    }
    public string Stats {get{return all==100&&error==null?"Waiting for reliable GPU counters":string.Format("Total 3D {0:F1}% (this app {1:F1}%), VRAM {2:F2} GiB, free RAM {3:F2} GiB",all,own,vram,free);}}
    public bool Ready(){
        if(error!=null)throw new Exception(error);
        if(vram>7.85f)throw new Exception("Video memory budget reached");
        return true; // free-RAM and GPU-load waits removed
    }
    double start;
    public void Begin(){
        int waits=0;
        while(!Ready()){
            if((waits++%30)==0)Console.WriteLine("Waiting for headroom. "+Stats);
            Thread.Sleep(250);
        }
        start=clock.Elapsed.TotalSeconds;
    }
    double next;
    double estimate=.0089,actual=.0089,allowance=-1;
    int frames,previousTick;
    double previousReading,recentGpu;
    public bool LiveSlot(){
        double t=clock.Elapsed.TotalSeconds;
        if(t<next){Idle(Math.Min(.005,next-t));return false;}
        if(!Ready()){Idle(.008);return false;}
        if(all>=66&&allowance>.03)allowance=Math.Max(.028,Math.Min(allowance,(own-(all-59))*.0098));
        start=t;return true;
    }
    public void Finished(double gpuSeconds){
        frames++;
        double t=clock.Elapsed.TotalSeconds;
        // A timestamp query includes time when another application preempts
        // the GPU. Calibrate it against this process's measured 3D activity.
        // React to another user's load first, then grow in small steps.
        if(previousTick!=tick){
            double elapsed=sampledAt-previousReading;
            if(previousTick!=0&&own>1&&frames>=3&&elapsed>.20&&elapsed<.42){
                double service=own*.01*elapsed/frames;
                double mix=frames>=8?.46:.24;
                estimate+=(Math.Min(.021,Math.Max(.0035,service))-estimate)*mix;
            }
            previousReading=sampledAt;previousTick=tick;frames=0;
            double safe=Math.Max(.019,Math.Min(Math.Min(Ceiling*.01,.54),.01*(61-external)));
            if(allowance<0)allowance=external<8?safe:Math.Min(.142,safe);
            else allowance=Math.Min(safe,allowance+Math.Min(.024,Math.Max(0,(60-all)*.0024)));
            if(all>63)allowance=Math.Min(allowance,Math.Max(.028,(own-(all-60)*.87)*.01));
        }
        if(gpuSeconds>0){
            double observation=Math.Min(estimate*1.41,Math.Min(.026,gpuSeconds));
            actual+=(observation-actual)*(observation>actual?.37:.21);
        }
        double cost=Math.Max(estimate*.93,Math.Min(estimate*1.174,actual));
        // Catch a sudden rise in drawing cost before the next PDH sample.
        // A single preemption should not slow the chase, but sustained heavy
        // frames (such as the double canopy) need a longer idle interval.
        if(gpuSeconds>0){
            double pair=Math.Min(recentGpu,gpuSeconds);
            double sustained=Math.Min(.041,pair);
            if(sustained>estimate*1.14)cost=Math.Max(cost,sustained*.94);
            recentGpu=gpuSeconds;
        }
        double interval=Math.Max(1.0/60,cost/Math.Max(.019,allowance));
        // Keep an absolute 60 Hz phase when Windows wakes us a fraction
        // late. Never carry a backlog across a slow frame or a pause.
        double phase=Math.Max(start-.00057,Math.Min(start,next));
        next=Math.Max(phase+interval,t+.00032);
    }
    double lastRead=-15;
    public void End(){
        // A long frame-by-frame run can be throttled further without restarting.
        if(Measuring&&!live&&clock.Elapsed.TotalSeconds-lastRead>4){
            lastRead=clock.Elapsed.TotalSeconds;
            try{
                float cap;
                if(File.Exists("work/ceiling.txt")&&float.TryParse(File.ReadAllText("work/ceiling.txt"),out cap))
                    Ceiling=Math.Max(2,Math.Min(Offline?90:57,cap));
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        // Render is synchronized by staging readback or a GPU event. Include CPU submit
        // time for extra margin when the system is already busy.
        double fraction=Math.Min(live?.52:.43,Math.Min(Ceiling*.01,Math.Max(.022,(62-external)*.0093)));
        if(Offline){
            // Duty spans serial CPU submission, GPU completion and readback.
            // Reserve space for other users. Actual 3D is sampled independently.
            double other=external;
            double room=Math.Max(.022,(64-other)*(other>19?.0116:.0142));
            fraction=Math.Min(Ceiling*.01,Math.Min(.90,room));
            if(all>61)fraction*=Math.Max(.32,1-(all-61)*.079);
            if(all>=70)fraction=Math.Min(fraction,.025);
        }
        double work=clock.Elapsed.TotalSeconds-start;
        double deadline=start+Math.Max(Offline?0:live?1.0/60:1.0/45,work/fraction);
        if(Offline){
            double gap;
            while((gap=deadline-clock.Elapsed.TotalSeconds)>.00004)
                Idle(Math.Min(.061,gap));
            return;
        }
        int ms=(int)((deadline-clock.Elapsed.TotalSeconds)*1000);
        if(ms>0)Thread.Sleep(ms);
    }
    public void Dispose(){stopped=true;if(worker!=null)worker.Join();if(query!=P.Zero)PdhCloseQuery(query);if(log!=null)log.Dispose();if(timer!=P.Zero)CloseHandle(timer);}
}