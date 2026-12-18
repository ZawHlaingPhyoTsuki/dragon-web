using System;
using System.Collections.Generic;
using P=System.IntPtr;
unsafe class Drift{
    Device d;
    Device.Tex leaf;
    P motes,vtx,pigment;
    int n;
    public Drift(Device device,Land land,Grove trees){
        d=device;vtx=d.Compile("Drift","Wind",true);pigment=d.Compile("Drift","Leaf",false);
        leaf=Ink.Falling(d);Rand rng=new Rand(73091);
        List<Instance> p=new List<Instance>();
        foreach(Instance tree in trees.trees){
            if(tree.col.x<.47f)continue;
            V basePt=tree.p;
            int howMany=basePt.z<28&&basePt.y>150?144:18;
            howMany=Math.Min(204,howMany);
            if(M.Abs(basePt.x-Journey.Route(basePt.z))>165)howMany=3;
            for(int j=0;j<howMany;j++){
                V q=basePt+rng.Disc(10.54f*tree.size);
                p.Add(new Instance(q,rng.Range(.089f,.264f),rng.Color(0xaa170b,0xff6a0a),rng.Range(0,M.Tau),rng.F(),rng.F(),tree.size*17,0));
            }
        }
        for(int j=0;j<13868;j++){
            float z=rng.Range(524,955);
            float x=Journey.Route(z)+rng.Range(-26,26);
            float y=M.Max(0,land.Sample(x,z));
            p.Add(new Instance(new V(x,y+.074f,z),rng.Range(.111f,.254f),rng.F()<.63f?rng.Color(0x9f0a0e,0xff4111):rng.Color(0xd5390f,0xf9bb27),
                rng.Range(0,M.Tau),rng.F(),rng.F(),rng.Range(11,26),0));
        }
        for(int j=0;j<23701;j++){
            float z=rng.Range(518,932);
            float x=Journey.Route(z)+rng.Range(-25,25);
            V q=land.Point(x,z).Up(.076f);
            if(q.y<1.01f)continue;
            p.Add(new Instance(q,rng.Range(.143f,.362f),rng.Color(0xad150b,0xef6817),rng.Range(0,M.Tau),rng.F(),rng.F(),0,2));
        }
        for(int j=0;j<10842;j++){
            float z=rng.Range(166,658);float x=Journey.Route(z)+rng.Range(-46,46);
            V q=land.Point(x,z).Up(rng.Range(.35f,3.01f));
            p.Add(new Instance(q,rng.Range(.013f,.046f),rng.Color(0xf6b73a,0xffe4a3),rng.Range(0,M.Tau),rng.F(),rng.F(),0,1));
        }
        for(int j=0;j<344;j++){
            V q=new V(rng.Range(-22,23),196.4f,rng.Range(-15,33));
            p.Add(new Instance(q,rng.Range(.098f,.192f),rng.Color(0xa51312,0xf65a0b),rng.Range(0,M.Tau),rng.F(),rng.F(),rng.Range(6.58f,19),0));
        }
        // Air crystals near cloud level, and fine sunlit pollen at every altitude.
        for(int j=0;j<1307;j++){
            p.Add(new Instance(new V(rng.F(),rng.F(),rng.F()),rng.Range(.009f,.042f),rng.Color(0xefba6c,0xffe5b3),rng.F()*M.Tau,rng.F(),rng.F(),0,3));
        }
        for(int j=0;j<682;j++){
            float x=rng.Range(-14,12),z=rng.Range(-14,8);
            V q=land.Point(x,z).Up(rng.Range(.111f,.231f));
            p.Add(new Instance(q,rng.Range(.126f,.283f),rng.Color(0x832414,0xef810a),rng.Range(0,M.Tau),rng.F(),rng.F(),0,2));
        }
        n=p.Count;fixed(Instance* data=p.ToArray())motes=d.Buffer(n*48,1,(P)data);
    }
    public void Draw(){
        d.Textures(5,leaf);d.Programs(vtx,pigment,3);d.Sprites(motes,n);
    }
}