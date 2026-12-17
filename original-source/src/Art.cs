using System;
using P=System.IntPtr;
partial class Painter{
    internal Kingdom city;internal Stone stone; Cataracts falls; Drift drift;
    Herons herons;Wakes wakes;WindBells lanterns;
    public bool path;
    Meadow meadow; internal Grove grove;
    Wyrm wyrm;P crown,enamel;
    partial void InitArt(){
        city=new Kingdom(d,land);meadow=new Meadow(d,land,city.paths);grove=new Grove(d,land);stone=new Stone(d,land,grove);falls=new Cataracts(d,stone);drift=new Drift(d,land,grove);
        wyrm=new Wyrm(d,land);herons=new Herons(d,land);wakes=new Wakes(d);lanterns=new WindBells(d,city);
        crown=d.Compile("Crown","Crown",true);
        enamel=d.Compile("Crown","Enamel",false);
    }
    partial void Animate(Pose pose,Camera cam){
        for(int i=0;i<stone.falls.Count;i++){Stone.Fall f=stone.falls[i];Set(24+i,f.p,f.width);}
        Set(40,new V(path?1:0,0,0));
        Set(16,pose.Axis.r);Set(17,pose.Axis.u);
        herons.Prepare(pose);wyrm.Animate(d,pose);wakes.Prepare(pose,cam,wyrm,manual||clearView);grove.Prepare(d,cam,lx,ly,centers,widths);
    }
    partial void DrawArt(int pass,Pose pose,Camera cam){
        bool main=pass==0&&!mirror;
        stone.Draw(cam,pass,centers[pass],widths[pass]);if(main)d.Mark(5);
        city.Draw(cam,pass,centers[pass],widths[pass]);if(main)d.Mark(6);
        grove.Draw(d,cam,pass,centers[pass],widths[pass],ultra);if(main)d.Mark(7);
        if(!mirror)meadow.Draw(d,cam,pass,centers[pass]);if(main)d.Mark(8);
        if(pass==0){falls.Draw();if(!mirror)drift.Draw();}
        herons.Draw(pass);
        if(main)d.Mark(9);
        if(pass==3&&d.Live)return;
        d.Programs(crown,pass==0?enamel:P.Zero,1);wyrm.Draw(d);if(main)d.Mark(10);
    }
    partial void Overlay(Pose pose,Camera cam){falls.Haze();wakes.Draw();lanterns.Draw();}
}