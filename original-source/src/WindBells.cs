using System;
using System.Collections.Generic;
using P=System.IntPtr;

// The six bells form a continuous ride. Each can also be reached on its
// own from either side. The centreline follows the original valley.
static class Passage{
    public static readonly string[] Names={"Sunweave Meadow","The Vermilion Wood","The Last Orchard","Veil of Rain","The Hanging Path","Sea of Clouds"};
    public static readonly float[] Z={574,738,895,1127,1352,1708};
    public static readonly float[] Radius={12.3f,12.7f,14.2f,23,25,68};
    public static readonly float[] Times=new float[6];
    public static readonly V[] Center=new V[6];
    static Passage(){
        for(int j=0;j<Z.Length;j++){
            Times[j]=TimeAt(Z[j]);Center[j]=Journey.Point(Times[j]);
        }
    }
    public static float TimeAt(float z){
        float low=2.55f,high=43;
        for(int j=0;j<16;j++){
            float t=(low+high)*.5f;
            if(Journey.Point(t).z<z)low=t;else high=t;
        }
        return (low+high)*.5f;
    }
}
unsafe sealed class WindBells{
    Device d;P point,lit,all;
    int count;
    public WindBells(Device device,Kingdom city){
        d=device;
        point=d.Compile("WindBells","Ember",true,3);lit=d.Compile("WindBells","Lantern",false);
        List<Instance> motes=new List<Instance>(city.lights);
        Rand random=new Rand(185435);
        for(int b=0;b<6;b++){
            V p=Passage.Center[b];
            for(int j=0;j<124;j++){
                float angle=(j+random.F())*M.Tau/124;
                V c=random.Color(0xff9832,0xffea89);
                float length=Passage.Radius[b]*(b==5?.632f:.881f);
                motes.Add(new Instance(p,length,c,angle,random.F(),random.F(),random.F(),1+b));
            }
        }
        for(int j=0;j<984;j++){
            float t=7.97f+j*(26.63f/984);
            V p=Journey.Point(t);
            V delta=random.Ring(random.Range(3.3f,8.2f));
            delta.y=random.Range(-1.07f,1.11f)+1.52f;
            motes.Add(new Instance(p+delta,random.Range(.053f,.183f),new V(1,.61f,.144f),t,random.F(),random.F(),random.F(),7));
        }
        count=motes.Count;
        fixed(Instance* p=motes.ToArray())all=d.Buffer(count*48,1,(P)p);
    }
    public void Draw(){
        d.StateMode(2,2);d.Programs(point,lit,3);d.Sprites(all,count);d.StateMode(1,0);
    }
}