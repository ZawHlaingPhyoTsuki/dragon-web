using System;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

sealed partial class Game:Form{
    [DllImport("user32")]static extern bool SetProcessDPIAware();
    [DllImport("xinput1_4.dll")]static extern uint XInputGetState(uint id,out Pad state);
    [StructLayout(LayoutKind.Sequential)]struct Pad{
        public uint packet;public ushort keys;public byte lt,rt;public short x,y,u,v;
    }
    internal static bool Benchmark;
    bool fullscreen=true,orbiting,muted,hiddenPointer;
    Point last,origin;
    bool dragging,testing;
    float dragX,dragY;
    static readonly string config="work/flight.cfg";
    void Settings(bool save){
        if(testing)return;
        try{
            if(save){
                File.WriteAllText(config, (game.assist?"1":"0")+(game.comfort?"1":"0")+(game.invert?"1":"0")+(game.ultra?"1":"0"));
            }else if(File.Exists(config)){
                string state=File.ReadAllText(config).Trim();
                if(state.Length==4){
                    game.assist=state[0]=='1';game.comfort=state[1]=='1';game.invert=state[2]=='1';game.ultra=state[3]=='1';
                    game.Reset();
                }
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    bool[] keys=new bool[256];
    ushort padKeys;
    Flight game;
    Bitmap opening;
    float progress;
    public static void Launch(bool diagnostic){
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using(Game form=new Game()){
            try{form.Loop(diagnostic);}
            catch(OperationCanceledException){if(!form.IsDisposed)throw;}
            finally{
                form.HidePointer(false);
                if(form.opening!=null)form.opening.Dispose();
            }
        }
    }
    Game(){
        Text="Above the Forgotten Kingdom";
        BackColor=Color.Black;StartPosition=FormStartPosition.Manual;KeyPreview=true;
        AutoScaleMode=AutoScaleMode.None;MaximizeBox=false;MinimizeBox=true;
        SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.Opaque,true);
        SizeWindow();
    }
    protected override void OnPaint(PaintEventArgs e){
        if(opening!=null)Lettering.Loading(e.Graphics,opening,ClientSize.Width,ClientSize.Height,progress);
    }
    void Loading(float fraction){
        if(opening==null)return;
        progress=fraction;Refresh();Application.DoEvents();
        if(IsDisposed)throw new OperationCanceledException();
    }
    void SizeWindow(){
        Rectangle display=Screen.FromControl(this).Bounds;
        FormBorderStyle=fullscreen?FormBorderStyle.None:FormBorderStyle.FixedSingle;
        int width=Math.Min(display.Width,display.Height*16/9);
        if(!fullscreen)width=(int)(width*.821);
        ClientSize=new Size(width,width*9/16);
        Location=new Point(display.Left+(display.Width-Width)/2,display.Top+(display.Height-Height)/2);
    }
    bool Down(Keys k){return keys[(int)k];}
    void Command(Keys key){
        if(game==null){if(key==Keys.Escape)Close();return;}
        if(key==Keys.Escape){if(game.help||game.paused)game.help=game.paused=false;else Close();}
        else if(key==Keys.R){game.Return();dragging=orbiting=false;}
        else if(key==Keys.G||key==Keys.C||key==Keys.I||key==Keys.U){
            if(key==Keys.G){game.assist=!game.assist;game.Tell(game.assist?"Wind assist on":"Wind assist off");}
            if(key==Keys.C){game.comfort=!game.comfort;game.Tell(game.comfort?"Steady camera":"Cinematic camera");}
            if(key==Keys.I){game.invert=!game.invert;game.Tell(game.invert?"Pitch inverted":"Pitch normal");}
            if(key==Keys.U){game.ultra=!game.ultra;game.Tell(game.ultra?"Ultra graphics":"High graphics");}
            Settings(true);
        }
        else if(key==Keys.F)game.Tour();
        else if(key==Keys.Space&&!game.paused)game.TakeOff();
        else if(key==Keys.H){game.help=!game.help;game.paused=game.help;}
        else if(key==Keys.P){game.paused=!game.paused;game.help=false;}
        else if(key==Keys.M)muted=!muted;
        else if(key==Keys.F11){fullscreen=!fullscreen;SizeWindow();}
    }
    protected override void OnKeyDown(KeyEventArgs e){
        int k=(int)e.KeyCode;
        if(k<256&&!keys[k]){keys[k]=true;Command(e.KeyCode);}
        base.OnKeyDown(e);
    }
    protected override void OnKeyUp(KeyEventArgs e){
        int k=(int)e.KeyCode;if(k<256)keys[k]=false;base.OnKeyUp(e);
    }
    void HidePointer(bool hide){
        if(hiddenPointer==hide)return;
        if(hide)Cursor.Hide();else Cursor.Show();
        hiddenPointer=hide;
    }
    protected override void OnMouseLeave(EventArgs e){HidePointer(false);base.OnMouseLeave(e);}
    protected override void OnFormClosed(FormClosedEventArgs e){HidePointer(false);base.OnFormClosed(e);}
    protected override void OnDeactivate(EventArgs e){
        HidePointer(false);
        Array.Clear(keys,0,keys.Length);orbiting=dragging=false;dragX=dragY=0;
        if(game!=null){game.Center();if(game.mode!=Flight.State.Perched)game.paused=true;}
        base.OnDeactivate(e);
    }
    protected override void OnMouseDown(MouseEventArgs e){
        if(e.Button==MouseButtons.Right){orbiting=true;last=e.Location;}
        if(e.Button==MouseButtons.Left&&game!=null){
            Keys button=ButtonAt(e.Location);
            if(button!=Keys.None)Command(button);
            else if(!game.paused&&(game.mode==Flight.State.Free||game.mode==Flight.State.Leap||game.mode==Flight.State.Guided)){
                dragging=true;origin=e.Location;dragX=dragY=0;
            }
        }
        base.OnMouseDown(e);
    }
    Keys ButtonAt(Point p){
        int x=p.X*1920/Math.Max(1,ClientSize.Width),y=p.Y*1080/Math.Max(1,ClientSize.Height);
        if(game.paused){
            if(x>=1087&&x<1541&&y>=382&&y<614){
                int idx=(y-382)/58;return idx==0?Keys.G:idx==1?Keys.C:idx==2?Keys.I:Keys.U;
            }
            return x>=847&&x<1078&&y>922&&y<1020?(game.help?Keys.H:Keys.P):Keys.None;
        }
        if(game.mode!=Flight.State.Perched||y<890||y>=1051)return Keys.None;
        if(y<961)return x>809&&x<1111?Keys.G:Keys.None;
        if(x>653&&x<921)return Keys.Space;
        if(x>=921&&x<1130)return Keys.F;
        if(x>=1130&&x<1314)return Keys.H;
        return Keys.None;
    }
    protected override void OnMouseMove(MouseEventArgs e){
        if(orbiting&&game!=null){
            float speed=game.comfort?.0037f:.0053f;
            game.Orbit((last.X-e.X)*speed,(last.Y-e.Y)*speed*(game.invert?-1:1));last=e.Location;
        }
        if(dragging){
            float reach=Math.Max(69,ClientSize.Height*.142f);
            dragX=Stick((e.X-origin.X)/reach,.061f);dragY=Stick((origin.Y-e.Y)/reach,.061f);
        }
        base.OnMouseMove(e);
    }
    protected override void OnMouseUp(MouseEventArgs e){
        if(e.Button==MouseButtons.Right){orbiting=false;if(game!=null)game.Center();}
        if(e.Button==MouseButtons.Left){dragging=false;dragX=dragY=0;}base.OnMouseUp(e);
    }
    protected override void OnMouseCaptureChanged(EventArgs e){
        if(!Capture){dragging=orbiting=false;dragX=dragY=0;if(game!=null)game.Center();}
        base.OnMouseCaptureChanged(e);
    }
    protected override void OnMouseWheel(MouseEventArgs e){
        if(game!=null)game.zoom=M.Limit(game.zoom-e.Delta*.014f,-4.25f,24);
        base.OnMouseWheel(e);
    }
    static float Stick(float x,float dead){
        float u=M.Sat((M.Abs(x)-dead)/(1-dead));
        return Math.Sign(x)*u*(.668f+.332f*u);
    }
    static float Axis(float x){return Stick(x/32767,.156f);}
    uint padSlot=4;
    long rescan;
    bool Poll(out Pad p){
        p=new Pad();
        if(padSlot<4){
            if(XInputGetState(padSlot,out p)==0)return true;
            padSlot=4;padKeys=0;
        }
        long now=Stopwatch.GetTimestamp();
        if(now<rescan)return false;
        rescan=now+Stopwatch.Frequency*3/4;
        for(uint slot=0;slot<4;slot++){
            if(XInputGetState(slot,out p)==0){padSlot=slot;return true;}
        }
        return false;
    }
    Input ReadFlightInput(){
        Pad p;
        bool connected=Poll(out p);
        return MixInput(connected,p);
    }
    Input MixInput(bool connected,Pad pad){
        Input i=new Input();
        i.bank=(Down(Keys.A)||Down(Keys.Left)?-1:0)+(Down(Keys.D)||Down(Keys.Right)?1:0);
        i.climb=(Down(Keys.W)||Down(Keys.Up)?1:0)+(Down(Keys.S)||Down(Keys.Down)?-1:0);
        i.beat=Down(Keys.Space)?1:0;i.drive=Down(Keys.ShiftKey)?1:0;i.brake=Down(Keys.ControlKey)?1:0;
        i.lookX=(Down(Keys.Q)?1:0)-(Down(Keys.E)?1:0);
        if(dragging){i.bank=M.Limit(i.bank+dragX,-1,1);i.climb=M.Limit(i.climb+dragY,-1,1);}
        if(connected){
            int pressed=pad.keys&~padKeys;
            if((pressed&0x1000)!=0)Command(Keys.Space);
            if((pressed&0x8000)!=0)Command(Keys.F);
            if((pressed&0x4000)!=0)Command(Keys.R);
            if((pressed&0x10)!=0)Command(Keys.P);
            if((pressed&0x20)!=0)Command(Keys.H);
            if((pressed&0x2000)!=0&&game.paused)Command(Keys.Escape);
            if((pressed&4)!=0)Command(Keys.G);
            if((pressed&8)!=0)Command(Keys.C);
            if((pressed&1)!=0)Command(Keys.I);
            if((pressed&2)!=0)Command(Keys.U);
            padKeys=pad.keys;
            i.bank=M.Limit(i.bank+Axis(pad.x),-1,1);i.climb=M.Limit(i.climb+Axis(pad.y),-1,1);
            i.drive=M.Max(i.drive,M.Sat((pad.rt-14)/241f));i.brake=M.Max(i.brake,M.Sat((pad.lt-14)/241f));
            if((pad.keys&0x1000)!=0)i.beat=1;
            i.lookX-=Axis(pad.u);i.lookY=Axis(pad.v);
        }else padKeys=0;
        if(game.invert){i.climb=-i.climb;i.lookY=-i.lookY;}
        return i;
    }
    void Loop(bool diagnostic){
        testing=diagnostic;
        if(Budget.Free()<6.15f)throw new Exception("Waiting for memory. Please leave at least 6.2 GiB available when starting the game.");
        if(!diagnostic){
            opening=Lettering.Opening();Show();Loading(.03f);
        }else if(!Benchmark&&!Probe){
            using(Bitmap splash=Lettering.Opening())
            using(Bitmap view=new Bitmap(1920,1080))
            using(Graphics g=Graphics.FromImage(view)){
                Lettering.Loading(g,splash,1920,1080,.61f);
                view.Save("review/control-opening.png",System.Drawing.Imaging.ImageFormat.Png);
            }
        }
        Land land=new Land();Loading(.12f);
        using(Budget budget=new Budget(true))
        using(Painter p=new Painter(Handle,land,false,Loading))
        using(Audio audio=new Audio(diagnostic)){
            Lettering ui=new Lettering(p.d);
            Loading(1);
            game=new Flight(land,p.city,p.stone,p.grove);Settings(false);
            if(opening!=null){opening.Dispose();opening=null;}
            if(Probe){Timed(p,budget,audio,ui);return;}
            if(diagnostic&&!Benchmark)CheckInputs();
            var timer=Stopwatch.StartNew();double previous=0;
            int frame=0;
            IntPtr window=Handle;
            double cost=0,peak=0,gpu=0;
            var section=new Stopwatch();section.Start();
            if(Device.Analyze)System.IO.File.WriteAllText("work/profile.csv","time,far,mid,near,mirror,terrain,stone,city,grove,meadow,drift,dragon,spray,clouds,fog,bloom,fxaa,total\n");
            while(!IsDisposed&&(diagnostic||Visible)){
                if(!diagnostic){
                    Application.DoEvents();
                    if(IsDisposed||!Visible)break;
                    if(!ContainsFocus||WindowState==FormWindowState.Minimized){audio.Update(game,true);Thread.Sleep(46);previous=timer.Elapsed.TotalSeconds;continue;}
                }
                if(!budget.LiveSlot())continue;
                double now=timer.Elapsed.TotalSeconds;
                float dt=M.Min((float)(now-previous),.06667f);previous=now;
                Input keys=diagnostic?new Input():ReadFlightInput();
                if(diagnostic){
                    dt=1/60f;
                    if(!Benchmark){
                        if(frame==1||frame==2)Command(Keys.F11);
                        if(frame<=2){
                            int y=ClientSize.Height*990/1080;
                            if(ButtonAt(new Point(ClientSize.Width*760/1920,y))!=Keys.Space||
                               ButtonAt(new Point(ClientSize.Width*1020/1920,y))!=Keys.F||
                               ButtonAt(new Point(ClientSize.Width*1200/1920,y))!=Keys.H)
                                throw new Exception("Title hit test failed");
                        }
                        if(frame==5){
                            OnMouseDown(new MouseEventArgs(MouseButtons.Left,1,ClientSize.Width/2,ClientSize.Height*970/1080,0));
                            if(game.paused||game.help)throw new Exception("Resume button failed");
                        }
                        if(window!=Handle)throw new Exception("Window toggle changed presentation surface");
                        if(frame==3||frame==4)Command(Keys.M);
                    }
                    if(frame==4)Command(Keys.H);if(frame==6)Command(Keys.F);
                    if(!Benchmark&&frame==7){
                        Command(Keys.C);Command(Keys.G);Command(Keys.I);Command(Keys.U);
                        if(!game.comfort||!game.assist||!game.invert||!game.ultra)throw new Exception("Settings check failed");
                        Command(Keys.C);Command(Keys.G);Command(Keys.I);Command(Keys.U);
                    }
                }
                game.Step(keys,dt);
                if(Benchmark){game.pose=Journey.At(frame*.1f);game.camera=Journey.Shot(game.pose);}
                if(!diagnostic){
                    Point mouse=PointToClient(Cursor.Position);
                    bool inside=ClientRectangle.Contains(mouse);
                    HidePointer(inside&&!game.paused&&game.mode!=Flight.State.Perched);
                    Cursor=inside&&ButtonAt(mouse)!=Keys.None?Cursors.Hand:Cursors.Default;
                }
                audio.Update(game,muted);if(diagnostic)audio.Advance();
                p.clearView=game.mode==Flight.State.Free;
                p.comfort=game.comfort;p.cinema=Benchmark||game.mode==Flight.State.Guided;
                p.ultra=game.ultra;
                p.path=game.assist&&p.clearView;
                p.manual=!Benchmark&&game.mode!=Flight.State.Guided;
                p.Draw(game.pose,game.camera);
                ui.Draw(game);
                p.d.Present();
                budget.Finished(p.d.GPUSeconds);
                if(Device.Analyze&&frame>0){
                    string line=((frame-1)*.1f).ToString("F1");
                    foreach(double value in p.d.stages)line+=","+value.ToString("F3");
                    line+=","+(p.d.GPUSeconds*1000).ToString("F3");
                    System.IO.File.AppendAllText("work/profile.csv",line+"\n");
                }
                frame++;
                if(!diagnostic&&game.paused)Thread.Sleep(68);
                if(Benchmark){
                    double ms=(timer.Elapsed.TotalSeconds-now)*1000;
                    gpu+=p.d.GPUSeconds*1000;cost+=ms;peak=Math.Max(peak,ms);
                    if(frame%50==0||frame==430){
                        int howMany=frame==430?30:50;
                        Console.WriteLine("{0:F1}s: avg render {1:F2}ms max {2:F2}ms paced {3:F2}fps GPU {5:F2}ms {4}",frame*.1,cost/howMany,peak,howMany/section.Elapsed.TotalSeconds,budget.Stats,gpu/howMany);
                        cost=peak=gpu=0;section.Restart();
                    }
                    if(frame>=430)break;
                }else if(diagnostic&&frame>=12){Console.WriteLine("Window and swap-chain test passed. "+budget.Stats);break;}
            }
        }
    }
}