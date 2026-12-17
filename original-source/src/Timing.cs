using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows.Forms;

sealed partial class Game{
    internal static bool Probe,Upper,Lap,Ride;
    // Exercise the application's actual input path in a hidden test window.
    // Supply analogue samples in memory, without sending system input.
    void CheckInputs(){
        Pad empty=new Pad();
        Input idle=MixInput(true,new Pad{x=2183,y=-3668,u=710,v=3331,rt=9});
        if(idle.Active||idle.lookX!=0||idle.lookY!=0)throw new Exception("Pad dead zone failed");
        Pad example=new Pad{x=-32768,y=32767,u=32767,v=-32768,lt=135,rt=255,keys=0x1000};
        Input axes=MixInput(true,example);
        if(game.mode!=Flight.State.Leap||axes.bank!= -1||axes.climb!=1||axes.lookX!= -1||
           axes.lookY!= -1||axes.beat!=1||axes.drive!=1||Math.Abs(axes.brake-.5f)>.01f)
            throw new Exception("Analogue mapping failed");
        MixInput(true,new Pad{keys=15});
        MixInput(true,new Pad{keys=15});
        Input reversed=MixInput(true,example);
        if(!game.comfort||!game.assist||!game.invert||!game.ultra||reversed.climb!= -1||reversed.lookY!=1)
            throw new Exception("D-pad toggle or inversion failed");
        MixInput(true,new Pad{keys=15});MixInput(true,empty);
        MixInput(true,new Pad{keys=0x20});
        if(!game.paused||!game.help)throw new Exception("Controller help failed");
        MixInput(true,new Pad{keys=0x2000});
        if(game.paused||game.help)throw new Exception("Controller resume failed");
        MixInput(false,empty);
        int x=ClientSize.Width/2,y=ClientSize.Height/2;
        OnMouseDown(new MouseEventArgs(MouseButtons.Left,1,x,y,0));
        OnMouseMove(new MouseEventArgs(MouseButtons.Left,0,x+40,y-67,0));
        Input mouse=MixInput(false,empty);
        OnMouseUp(new MouseEventArgs(MouseButtons.Left,1,x+40,y-67,0));
        if(mouse.bank<=0||mouse.climb<=mouse.bank||MixInput(false,empty).Active)
            throw new Exception("Mouse steering failed");
        OnKeyDown(new KeyEventArgs(Keys.W));OnKeyDown(new KeyEventArgs(Keys.A));
        Input diagonal=MixInput(false,empty);
        OnKeyUp(new KeyEventArgs(Keys.W));OnKeyUp(new KeyEventArgs(Keys.A));
        if(diagonal.bank!= -1||diagonal.climb!=1||MixInput(false,empty).Active)
            throw new Exception("Keyboard steering failed");
        game.Reset();
        Console.WriteLine("Synthetic keyboard, mouse, analogue, trigger, D-pad and button checks passed.");
    }
    // Same device, frame pacing, feedback, scene and presentation path as play.
    // Probe advances in 60 Hz steps, reports real elapsed time separately.
    // Lap follows the full guided route on the real clock.
    // Ride measures the live flight model, trail, inputs and camera.
    void Timed(Painter p,Budget budget,Audio audio,Lettering ui){
        Directory.CreateDirectory("review/v2");
        string name=(Upper?"ultra":"high")+(Ride?"-ride":Lap?"-lap":"");
        float[] anchor={.05f,10.53f,13.62f,17.12f,21.03f,31.56f,36.55f,42.58f};
        byte[] pixels=new byte[1920*1080*4];
        var views=new List<string>();
        var clock=Stopwatch.StartNew();var times=new List<double>();var gaps=new List<double>();
        double ms=0,seconds=0,cost=0;
        int frames=0;
        using(var log=new StreamWriter("work/pace-"+name+".csv")){
            log.WriteLine("time,step,section,elapsedMs,renderMs,gpuMs");
            game.ultra=p.ultra=Upper;
            if(Ride){game.assist=true;game.TakeOff();}
            else game.Tour();
            p.cinema=true;p.manual=false;float rideTime=0;
            for(int part=0;part<(Lap?1:anchor.Length);part++){
                int n=0;double last=0;
                while(true){
                    if(!budget.LiveSlot())continue;
                    double now=clock.Elapsed.TotalSeconds;
                    float dt=n==0?0:M.Min(.06667f,(float)(now-last));
                    if(!Lap){
                        game.cinematic=anchor[part]+n/60f;
                        if(n==0){game.Step(new Input(),0);if(part>0)game.Tour();}
                        game.Step(new Input(),1/60f);
                    }else if(Ride){
                        Input keys=new Input();
                        if(rideTime>5&&rideTime<5.49f)keys.bank=.694f;
                        if(rideTime>13&&rideTime<14)keys.climb=.45f;
                        if(rideTime>25.6f)keys.drive=.83f;
                        if(rideTime>26.6f)keys.beat=1;
                        game.Step(keys,dt);
                        rideTime+=dt;
                    }else game.Step(new Input(),dt);
                    audio.Update(game,false);audio.Advance();
                    p.clearView=p.manual=game.mode==Flight.State.Free;
                    p.manual=game.mode!=Flight.State.Guided;
                    p.cinema=!p.manual;p.path=game.assist&&p.clearView;p.comfort=game.comfort;
                    p.Draw(game.pose,game.camera);
                    ui.Draw(game);
                    p.d.Present();
                    budget.Finished(p.d.GPUSeconds);
                    double draw=(clock.Elapsed.TotalSeconds-now)*1000;
                    if(n>=(Lap?14:2)){
                        double gpu=p.d.GPUSeconds*1000,delta=now-last;
                        frames++;cost+=draw;ms+=gpu;seconds+=delta;
                        times.Add(gpu);gaps.Add(delta*1000);
                        log.WriteLine("{0:F4},{1},{2},{3:F4},{4:F4},{5:F4}",game.pose.time,n,part,delta*1000,draw,gpu);
                    }
                    last=now;n++;
                    if(Ride?rideTime>=28:Lap?game.mode==Flight.State.Free:n>=12)break;
                }
                if(!Lap){
                    p.d.ReadPixels(pixels);
                    string path="review/v2/live-"+name+"-"+part+".png";
                    Images.Save(pixels,path);views.Add(path);game.Reset();game.Tour();
                }
            }
        }
        times.Sort();gaps.Sort();
        Console.WriteLine("{0} {1} frames / {2:F3} seconds = {3:F2} fps. CPU submit {4:F2} ms. GPU mean {5:F2} ms median {6:F2} ms, 95th {7:F2} ms. 95th start interval {8:F2} ms. {9}",
            name,frames,seconds,frames/seconds,cost/frames,ms/frames,times[frames/2],times[frames*95/100],gaps[frames*95/100],budget.Stats);
        if(Ride)Console.WriteLine("Manual test finished at {0} with {1} bells",game.pose.p,game.Found);
        if(views.Count>0)Images.Sheet("review/v2/live-"+name+".png",views.ToArray(),4,480);
    }
}
