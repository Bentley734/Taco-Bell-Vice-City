using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Reflection;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Web.Script.Serialization;

// All disk paths and offsets for game content come from the embedded catalog.
// A backup never supplies an arbitrary path or offset for a write.
internal sealed class Engine : IDisposable {
#pragma warning disable 0649
    public class Legacy { public string hash, delta, deltaSha256; }
    public class Region : Legacy {
        public string archive, originalHash, installedHash;
        public long offset,archiveSize; public int length; public Legacy[] legacy;
    }
    public class Chunk {
        public int id,rawLen,srcLen,dstLen,srcPad,dstPad;
        public long pos; public string originalHash,installedHash,delta; public string[] rawHashes;
    }
    public class Sheet { public int slot; public string before,after; public Chunk[] chunks; }
    public class Pool { public string path,keys; public int rows,count; public Sheet[] textures; }
    public class Catalog { public Pool[] pools; public Region[] models; }
#pragma warning restore 0649
    sealed class Block {
        public string Id; public long At;
        public byte[] Prev,Clean,Mod;
        public int Index=-1,PrevPad,ModPad,CleanPad;
        public byte[] To(bool install) {return install?Mod:Clean;}
        public int Pad(bool install) {return install?ModPad:CleanPad;}
        public bool Is(bool installed) {
            return Pad(installed)==PrevPad && Same(Prev,To(installed));
        }
    }
    sealed class Target {
        public string Name,Path; public long Length,Time,ResultLength;
        public Pool Spec; public byte[] Table,Replacement;
        public List<Block> Parts=new List<Block>();
        public bool Dirty;
        public string Short {get{return System.IO.Path.GetFileName(Name);}}
    }
    readonly string root,store;
    readonly Action<string,int> progress;
    readonly Catalog cat;
    readonly ZipArchive pkg;
    readonly List<Target> files=new List<Target>();
    const ulong Mask=0x3ffffffUL;
    const string Originals="Originals.tbb";
    static void Require(bool good,string reason) { if(!good)throw new InvalidDataException(reason); }
    static byte[] Read(Stream f,long at,int n) {
        f.Position=at;byte[] b=new byte[n];int done=0;
        while(done<n){int x=f.Read(b,done,n-done);if(x==0)throw new EndOfStreamException();done+=x;}
        return b;
    }
    static string Hex(byte[] b){return BitConverter.ToString(b).Replace("-","").ToLowerInvariant();}
    static byte[] Unhex(string s){byte[] b=new byte[s.Length/2];for(int i=0;i<b.Length;i++)b[i]=Convert.ToByte(s.Substring(i*2,2),16);return b;}
    static string Hash(Stream f){using(var sha=new SHA256Cng())return Hex(sha.ComputeHash(f));}
    static string H(byte[] b){using(var s=new MemoryStream(b,false))return Hash(s);}
    static bool Same(byte[] a,byte[] b){
        if(a==b)return true;if(a.Length!=b.Length)return false;
        for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return false;
        return true;
    }
    static byte[] Mix(byte[] data,byte[] patch,int length){
        Require(patch.Length>=length && patch.Length>=data.Length,"Invalid patch extent.");
        byte[] output=new byte[length];
        for(int i=0;i<length;i++)output[i]=(byte)((i<data.Length?data[i]:0)^patch[i]);
        return output;
    }
    static void Regular(string p) {
        if(File.Exists(p)||Directory.Exists(p))
            Require((File.GetAttributes(p)&FileAttributes.ReparsePoint)==0,"Linked path refused: "+p);
    }
    string Safe(string name) {
        string p=root;
        foreach(var s in name.Split('/','\\')){
            Require(s!=""&&s!="."&&s!=".."&&s.IndexOfAny(Path.GetInvalidFileNameChars())<0,"Bad file name.");
            p=Path.Combine(p,s);Regular(p);
        }
        return p;
    }
    static void Closed(){
        foreach(var p in Process.GetProcesses())using(p){
            string name;try{name=p.ProcessName.ToLowerInvariant();}catch(InvalidOperationException){continue;}
            if(name=="vodka" || name.StartsWith("vodka-vicki") || name=="larp" || name.StartsWith("larp-znver") ||
                name=="game_scarlett_master" || name=="americas" || name=="threadline" || name.StartsWith("viceline studio") || name=="vicelinestudio")
                throw new IOException("Close "+p.ProcessName+" before changing game files.");
        }
    }
    byte[] Payload(string key) {
        var e=pkg.GetEntry(key);
        Require(e!=null&&e.Length>0&&e.Length<32000000,"Missing installer data: "+key);
        using(var input=e.Open())using(var output=new MemoryStream()){input.CopyTo(output);return output.ToArray();}
    }
    Engine(string folder,Action<string,int> cb) {
        Require(!String.IsNullOrWhiteSpace(folder)&&Directory.Exists(folder),"Select the game folder containing levels.rpf.");
        root=new DirectoryInfo(folder).FullName;Regular(root);
        store=Safe("TacoBell-Backups-v2");progress=cb;
        var payload=Assembly.GetExecutingAssembly().GetManifestResourceStream("tacobell.zip");
        Require(payload!=null&&Hash(payload)==Release.Digest,"Damaged installer. Use a fresh copy.");
        payload.Position=0;pkg=new ZipArchive(payload,ZipArchiveMode.Read);
        cat=new JavaScriptSerializer().Deserialize<Catalog>(Encoding.UTF8.GetString(Payload("catalog.json")));
        Require(cat.models.Length==53 && cat.pools.Length==19 && cat.pools.Sum(x=>x.textures.Length)==47,"Bad catalog.");
    }
    public void Dispose(){pkg.Dispose();}
    Target Begin(string name){
        var path=Safe(name);var fi=new FileInfo(path);
        Require(fi.Exists,"Missing "+name+". Choose the 1.0.2.1 game folder.");
        return new Target{Name=name,Path=path,Length=fi.Length,Time=fi.LastWriteTimeUtc.Ticks};
    }
    static ulong Word(byte[] t,int i){return BitConverter.ToUInt64(t,16+i*8);}
    static long Phys(ulong w){return (long)(w&Mask)*256;}
    static long VA(ulong w){return (long)((w>>30)&0x3fffff)*4096;}
    static int Padding(ulong w){return (int)(w>>52);}
    static void Set(byte[] t,int i,ulong w){Buffer.BlockCopy(BitConverter.GetBytes(w),0,t,16+8*i,8);}
    static bool IsKnownZlib(byte[] bytes,int padding,Chunk c) {
        int packed=bytes.Length-padding;
        if(packed<8||bytes[0]!=0x78)return false;
        using(var f=new MemoryStream(bytes,2,packed-6,false))
        using(var z=new DeflateStream(f,CompressionMode.Decompress))
        using(var result=new MemoryStream()){
            byte[] buf=new byte[32768];int n;
            while((n=z.Read(buf,0,buf.Length))>0){if(result.Length+n>c.rawLen)return false;result.Write(buf,0,n);}
            return result.Length==c.rawLen&&c.rawHashes.Contains(H(result.ToArray()));
        }
    }
    Block Texture(FileStream f,Target file,Chunk c){
        ulong w=Word(file.Table,c.id),end=Word(file.Table,c.id+1);
        string err="Unknown texture edit in "+file.Short+" at chunk "+c.id+". Nothing will be overwritten.";
        Require(VA(w)==c.pos&&VA(end)-VA(w)==c.rawLen&&((w>>26)&15)==8,err);
        long size=Phys(end)-Phys(w);
        Require(size>Padding(w)&&size<16777216&&(size-c.srcLen)%4096==0,err);
        byte[] data=Read(f,Phys(w),(int)size);string hash=H(data);
        var part=new Block{Id=c.delta,At=Phys(w),Prev=data,PrevPad=Padding(w),CleanPad=c.srcPad,ModPad=c.dstPad,Index=c.id};
        if(hash!=c.originalHash&&hash!=c.installedHash) Require(IsKnownZlib(data,Padding(w),c),err);
        part.Mod=Payload(c.delta+".new");
        part.Clean=hash==c.originalHash?data:Mix(part.Mod,Payload(c.delta),c.srcLen);
        Require(H(part.Clean)==c.originalHash&&H(part.Mod)==c.installedHash&&part.Mod.Length==c.dstLen,err);
        return part;
    }
    Target ScanPool(Pool p) {
        var file=Begin(p.path);file.Spec=p;
        string err="Incompatible texture pool "+file.Short+". Expected build 1.0.2.1.";
        using(var f=File.OpenRead(file.Path)){
            var t=Read(f,0,16+p.rows*8);file.Table=t;
            Require(BitConverter.ToUInt32(t,0)==0x35534452 && BitConverter.ToInt32(t,4)==p.rows,err);
            long catalog=((t.Length+255)/256)*256;
            Require(Phys(Word(t,0))==catalog&&Phys(Word(t,p.rows-1))==f.Length&&
                VA(Word(t,p.rows-1))==(long)(BitConverter.ToUInt64(t,8)&0x00ffffffffffffffUL),err);
            for(int i=1;i<p.rows;i++)Require(Phys(Word(t,i))>Phys(Word(t,i-1))&&VA(Word(t,i))>VA(Word(t,i-1)),err);
            byte[] head=Read(f,catalog,16);
            Require(BitConverter.ToUInt32(head,0)==0x46505445&&BitConverter.ToInt32(head,4)==634&&
                BitConverter.ToInt32(head,8)==p.count&&H(Read(f,catalog+16+p.count*16,p.count*8))==p.keys,err);
            foreach(var sheet in p.textures){
                long at=catalog+16+sheet.slot*16;
                byte[] rec=Read(f,at,16);
                Require(Hex(rec)==sheet.before||Hex(rec)==sheet.after,err+" Slot "+sheet.slot+".");
                file.Parts.Add(new Block{Id=file.Short+"/"+sheet.slot,At=at,Prev=rec,Clean=Unhex(sheet.before),Mod=Unhex(sheet.after)});
                foreach(var c in sheet.chunks)file.Parts.Add(Texture(f,file,c));
            }
        }
        file.Parts.Sort((a,b)=>a.At.CompareTo(b.At));
        return file;
    }
    byte[] ApplyModel(byte[] data, Legacy item) {
        byte[] diff=Payload("m/"+item.delta);
        Require(H(diff)==item.deltaSha256,"Damaged model patch.");
        return Mix(data,diff,data.Length);
    }
    Target ScanArchive(IEnumerable<Region> edits) {
        var file=Begin(edits.First().archive);
        using(var f=File.OpenRead(file.Path)){
            if(file.Name=="levels.rpf") Require(H(Read(f,67793276944L,1016))=="5e2cd38dc131cc9ba59925d7d8de2b42e5896187d992dacb557328ca5aea0d4c",
                "The fountain model is incompatible with this edition.");
            foreach(var r in edits){
                Require(f.Length==r.archiveSize,"Unsupported version of "+file.Name+". Use 1.0.2.1.");
                byte[] prev=Read(f,r.offset,r.length);string hash=H(prev);
                var block=new Block{Id=r.archive+"/"+r.offset,Prev=prev,At=r.offset};
                if(hash==r.installedHash)block.Mod=prev;
                else{
                    Legacy variant=hash==r.originalHash?r:r.legacy.FirstOrDefault(l=>l.hash==hash);
                    Require(variant!=null,"Unknown model change in "+r.archive+" at "+r.offset+". No changes made.");
                    block.Mod=ApplyModel(prev,variant);
                }
                block.Clean=hash==r.originalHash?prev:ApplyModel(block.Mod,r);
                Require(H(block.Clean)==r.originalHash&&H(block.Mod)==r.installedHash,"Model data did not verify.");
                file.Parts.Add(block);
            }
        }
        return file;
    }
    static void Plan(Target f,bool install) {
        f.Dirty=f.Parts.Any(part=>!part.Is(install));
        f.ResultLength=f.Length;
        if(f.Spec==null)return;
        var t=f.Table;var next=(byte[])t.Clone();
        var spans=f.Parts.Where(x=>x.Index>=0).ToDictionary(x=>x.Index);
        long shift=0;
        for(int i=0;i<f.Spec.rows;i++){
            ulong w=Word(t,i); long pos=Phys(w)+shift;
            Require(pos>=0&&pos%256==0&&(ulong)(pos/256)<=Mask,"Texture file exceeds format limits.");
            w=(w&~Mask)|(ulong)(pos/256);
            Block b;
            if(spans.TryGetValue(i,out b)){
                w=(w&0xfffffffffffffUL)|((ulong)b.Pad(install)<<52);
                shift+=b.To(install).Length-b.Prev.Length;
            }
            Set(next,i,w);
        }
        f.ResultLength+=shift; f.Replacement=next;
    }
    void Scan(bool install) {
        files.Clear();
        foreach(var grp in cat.models.GroupBy(x=>x.archive)){
            progress("Checking "+grp.Key,2+files.Count);files.Add(ScanArchive(grp));
        }
        foreach(var p in cat.pools){
            progress("Checking "+Path.GetFileName(p.path),3+files.Count/2);
            files.Add(ScanPool(p));
        }
        foreach(var f in files)Plan(f,install);
    }
    string Summary(){
        int clean=0,mod=0;var regions=files.Where(f=>f.Spec==null).SelectMany(f=>f.Parts).ToList();
        foreach(var f in files.Where(f=>f.Spec!=null)){
            foreach(var s in f.Spec.textures){
                var group=f.Parts.Where(x=>x.Id==f.Short+"/"+s.slot||s.chunks.Any(c=>c.id==x.Index)).ToList();
                if(group.All(x=>x.Is(true)))mod++;else if(group.All(x=>x.Is(false)))clean++;
            }
        }
        return String.Format("Textures: {0}/47 updated, {1} original.  Archive regions: {2}/53 updated, {3} original.",
            mod,clean,regions.Count(x=>x.Is(true)),regions.Count(x=>x.Is(false)));
    }
    void WriteBackup(string path,bool stock){
        using(var f=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))
        using(var w=new BinaryWriter(f)){
            w.Write(stock?"BellOriginals2":"BellBefore2");
            foreach(var file in files){
                w.Write(file.Name);
                if(!stock && file.Table!=null){w.Write(file.Table.Length);w.Write(file.Table);}
                foreach(var b in file.Parts){
                    var data=stock?b.Clean:b.Prev;
                    w.Write(b.Id);w.Write(stock?b.CleanPad:b.PrevPad);w.Write(data.Length);w.Write(data);
                }
            }
            w.Flush();f.Flush(true);
        }
    }
    void VerifyBackup(string path,bool stock){
        Regular(path);
        using(var f=File.OpenRead(path))
        using(var r=new BinaryReader(f)){
            string err="Backup mismatch. Keep the backup folder intact. "+path;
            Require(r.ReadString()==(stock?"BellOriginals2":"BellBefore2"),err);
            foreach(var file in files){
                Require(r.ReadString()==file.Name,err);
                if(!stock&&file.Table!=null)Require(r.ReadInt32()==file.Table.Length&&Same(r.ReadBytes(file.Table.Length),file.Table),err);
                foreach(var b in file.Parts){
                    var data=stock?b.Clean:b.Prev;
                    Require(r.ReadString()==b.Id&&r.ReadInt32()==(stock?b.CleanPad:b.PrevPad)&&r.ReadInt32()==data.Length,err);
                    var restored=r.ReadBytes(data.Length);
                    Require(Same(restored,data),err);
                    if(stock)b.Clean=restored;
                }
            }
            Require(f.Position==f.Length,err);
        }
    }
    static void Unchanged(Target f){
        Regular(f.Path);var fi=new FileInfo(f.Path);
        Require(fi.Length==f.Length&&fi.LastWriteTimeUtc.Ticks==f.Time,"File changed during setup: "+f.Short);
    }
    static void Append(Stream output,HashAlgorithm sha,byte[] data,int n){
        output.Write(data,0,n);
        sha.TransformBlock(data,0,n,null,0);
    }
    static void CopyToOffset(Stream src,Stream dst,HashAlgorithm sha,byte[] buf,long until){
        Require(src.Position<=until&&until<=src.Length,"Overlapping texture sections.");
        while(src.Position<until){
            int n=src.Read(buf,0,(int)Math.Min(buf.Length,until-src.Position));
            if(n<=0)throw new EndOfStreamException();
            Append(dst,sha,buf,n);
        }
    }
    static void Stage(Target file,string tmp,bool install){
        Unchanged(file);string digest;
        byte[] buf=new byte[2*1024*1024];
        using(var src=new FileStream(file.Path,FileMode.Open,FileAccess.Read,FileShare.Read,65536,FileOptions.SequentialScan))
        using(var dst=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536,FileOptions.SequentialScan))
        using(var sha=new SHA256Cng()){
            Require(Same(Read(src,0,file.Table.Length),file.Table),"Texture table changed: "+file.Short);
            Append(dst,sha,file.Replacement,file.Replacement.Length);
            foreach(var b in file.Parts){
                CopyToOffset(src,dst,sha,buf,b.At);
                Require(Same(Read(src,b.At,b.Prev.Length),b.Prev),"Texture changed during setup: "+b.Id);
                if(b.Index>=0)Require(dst.Position==Phys(Word(file.Replacement,b.Index)),"Table position mismatch.");
                var data=b.To(install);
                Append(dst,sha,data,data.Length);
            }
            CopyToOffset(src,dst,sha,buf,src.Length);
            Require(dst.Length==file.ResultLength,"New pool size did not verify.");
            sha.TransformFinalBlock(new byte[0],0,0);digest=Hex(sha.Hash);dst.Flush(true);
        }
        using(var staged=new FileStream(tmp,FileMode.Open,FileAccess.Read,FileShare.Read,1048576,FileOptions.SequentialScan))
            Require(Hash(staged)==digest,"Staging readback failed: "+file.Short);
    }
    static void CheckResult(Target file,bool install){
        using(var f=File.OpenRead(file.Path)){
            Require(f.Length==file.ResultLength,"Unexpected final file size: "+file.Short);
            if(file.Table!=null) Require(Same(Read(f,0,file.Table.Length),file.Replacement),"Texture index verification failed.");
            foreach(var b in file.Parts){
                long pos=b.Index<0?b.At:Phys(Word(file.Replacement,b.Index));
                var data=b.To(install);
                Require(Same(Read(f,pos,data.Length),data),"Readback failed for "+b.Id);
            }
        }
    }
    static void WriteRange(FileStream stream,Block b,byte[] data){
        stream.Position=b.At;stream.Write(data,0,data.Length);stream.Flush(true);
        Require(Same(Read(stream,b.At,data.Length),data),"Archive readback failed for "+b.Id);
    }
    // Only temporary files that this operation created can be discarded.
    static void ClearStages(IEnumerable<Target> changed,string run,bool success){
        foreach(var f in changed){
            foreach(var ext in success?new[]{".new",".old"}:new[]{".new"}){
                var p=Path.Combine(run,f.Short+ext);
                try{Regular(p);if(File.Exists(p))File.Delete(p);}catch(IOException){}catch(UnauthorizedAccessException){}
            }
        }
    }
    string Apply(bool install){
        var textures=files.Where(f=>f.Dirty&&f.Spec!=null).ToArray();
        var archives=files.Where(f=>f.Dirty&&f.Spec==null).ToArray();
        long needed=textures.Sum(f=>f.ResultLength)+128L*1024*1024;
        Require(new DriveInfo(Path.GetPathRoot(root)).AvailableFreeSpace>=needed,
            "Free at least "+Math.Ceiling(needed/1073741824.0)+" GiB on the game drive, then retry.");
        string originals=Safe("TacoBell-Backups-v2/"+Originals);
        if(!install&&!files.Any(f=>f.Dirty))return "The original textures and models are already in place. No files changed.";
        progress("Saving and checking the original textures and model regions",15);
        Directory.CreateDirectory(store);Regular(store);
        string run=Path.Combine(store,"Run-"+DateTime.UtcNow.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(run);Regular(run);
        string prev=Path.Combine(run,"Before.tbb");
        WriteBackup(prev,false);VerifyBackup(prev,false);
        if(!File.Exists(originals)){
            var tmp=Path.Combine(run,"Originals.tmp");
            WriteBackup(tmp,true);VerifyBackup(tmp,true);File.Move(tmp,originals);
        }
        VerifyBackup(originals,true);
        File.WriteAllText(Path.Combine(run,"Details.txt"),(install?"Install":"Uninstall")+" "+DateTime.UtcNow.ToString("o")+"\r\n"+Summary()+
            "\r\nOriginals.tbb verified. The before snapshot records the input to this operation.\r\n"+
            String.Join("\r\n",files.Where(f=>f.Dirty).Select(f=>f.Name)));
        if(!files.Any(f=>f.Dirty))return "All 47 textures and 53 archive regions are already updated. Verified the originals backup. No game files changed.";
        var undo=new Stack<Action>();
        var handles=new Dictionary<Target,FileStream>();
        bool success=false;
        try{
            for(int i=0;i<textures.Length;i++){
                var f=textures[i];
                progress("Preparing and verifying "+f.Short,17+i*67/textures.Length);
                Stage(f,Path.Combine(run,f.Short+".new"),install);
            }
            Closed();
            foreach(var file in files)Unchanged(file);
            foreach(var file in archives)handles.Add(file,new FileStream(file.Path,FileMode.Open,FileAccess.ReadWrite,FileShare.None));
            foreach(var f in archives)
                foreach(var b in f.Parts)
                    Require(Same(Read(handles[f],b.At,b.Prev.Length),b.Prev),"An archive changed: "+b.Id);
            progress("Applying verified texture files",85);
            foreach(var file in textures){
                Unchanged(file);
                string older=Path.Combine(run,file.Short+".old"),live=file.Path;
                File.Replace(Path.Combine(run,file.Short+".new"),live,older);
                undo.Push(delegate{File.Replace(older,live,null);});
                CheckResult(file,install);
            }
            progress("Applying models, lighting and uniforms",92);
            foreach(var file in archives)foreach(var b in file.Parts){
                if(b.Is(install)) continue;
                var block=b;var f=handles[file];
                undo.Push(delegate{WriteRange(f,block,block.Prev);});
                WriteRange(f,block,block.To(install));
            }
            foreach(var file in archives)foreach(var b in file.Parts)
                Require(Same(Read(handles[file],b.At,b.Prev.Length),b.To(install)),"Final archive check failed: "+b.Id);
            progress("Finishing verification",98);
            File.WriteAllText(Path.Combine(run,"Verified.txt"),"47 textures and 53 archive regions verified.\r\n");
            success=true;
        }catch(Exception issue){
            var failures=new List<string>();
            while(undo.Count!=0){try{undo.Pop()();}catch(Exception e){failures.Add(e.Message);}}
            if(failures.Count!=0)throw new IOException(issue.Message+"\nRollback incomplete. Keep "+run+"\n"+String.Join("\n",failures));
            throw new IOException(issue.Message+"\nNo changes from this operation remain in the game files.",issue);
        }finally{
            foreach(var h in handles.Values)h.Dispose();
            ClearStages(textures,run,success);
        }
        return (install?"Installed":"Restored to stock")+": 47 textures and 53 archive regions verified.\nBackup: TacoBell-Backups-v2\\Originals.tbb";
    }
    internal static string Run(string path,string action,Action<string,int> callback){
        Require(action=="install"||action=="uninstall"||action=="check","Unknown action.");
        bool install=action=="install";
        if(action!="check")Closed();
        callback("Validating the installer",1);
        using(var guard=new System.Threading.Mutex(false,@"Local\TacoBellStandaloneV2")){
            bool locked;
            try{locked=guard.WaitOne(0);}catch(System.Threading.AbandonedMutexException){locked=true;}
            Require(locked,"Another copy of the installer is running.");
            try{
                using(var e=new Engine(path,callback)){
                    e.Scan(install);
                    string p=e.Safe("TacoBell-Backups-v2/"+Originals);
                    if(File.Exists(p))e.VerifyBackup(p,true);
                    string answer=action=="check"?e.Summary()+"\n"+(File.Exists(p)?"Originals backup verified.":"Compatible. A backup will be created before patching."):e.Apply(install);
                    callback("Verified",100);
                    return answer;
                }
            }finally{guard.ReleaseMutex();}
        }
    }
}
