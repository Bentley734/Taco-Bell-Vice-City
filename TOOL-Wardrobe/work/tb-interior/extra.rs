
pub fn layers(args: &[String]) {
 let mode=&args[1];
 let dest=Path::new(&args[2]);
 let work=Path::new("work/tb-interior/booth");
 for (pack,items) in [(1,vec![(5543,0x506422733c4559f9_u64),(8944,0x82573a65db070f41)]),(5,vec![(16233,0xea4a557a2a589fbd)]),(6,vec![(2427,0x2294c496d1917a6e)])]{
  let file=format!("ttdb_maps_{}_7.ttpf",pack);
  let f=Pack::open(&Path::new("../data/ttdb/maps").join(&file));
  let textures=eligible(&f);let mut edits=vec![];
  for &(id,key) in &items {
   let t=texture(&textures,id);
   assert!(t.fmt==Fmt::BC1&&t.chain.levels[0].w==256&&t.chain.levels[0].h==256);
   assert_eq!(f.texture_key(id),Some(key));
   let mut data=f.read(t.start,t.chain.size);
   let (tw,th,lut)=tile_offsets(t);
   let mut counts=vec![];
   for (m,l) in t.chain.levels.iter().enumerate(){
    let orig=work.join(format!("{id}-{m}.bc1"));
    let updated=work.join(format!("{id}-{m}.new"));
    let mut ordered=Vec::new();
    let chunk=&mut data[l.off..l.off+l.len];
    let new=if mode=="dump" {vec![]}else{fs::read(&updated).unwrap()};
    let mut count=0;
    for y in (0..l.h).step_by(4){ for x in (0..l.w).step_by(4){
     let tx=(x+l.ox)/4;let ty=(y+l.oy)/4;
     let at=(ty/th*(l.pw/4/tw)+tx/tw)*tw*th*8+lut[ty%th*tw+tx%tw];
     let b=&mut chunk[at..at+8];
     let p=ordered.len();ordered.extend_from_slice(b);
     if mode!="dump"&&b!=&new[p..p+8] {
       count+=1;
       assert_eq!(mode,"stage");
       b.copy_from_slice(&new[p..p+8])
     }
    }}
    if mode=="dump" {fs::write(orig,&ordered).unwrap();fs::write(work.join(format!("{id}-{m}.rgba")),t.read(&f,m).px).unwrap()}
    else if mode=="verify"{assert_eq!(new,ordered)}
    else{assert_eq!(fs::read(orig).unwrap(),ordered);assert_eq!(ordered.len(),new.len());}
    counts.push(count);
   }
   println!("{}  {}  {:?}",id,mode,counts);
   if mode=="stage" {assert!(counts[0]>0&&counts[0]<55);edits.push((t.start,data));}
  }
  if mode=="stage"{
    let out=dest.join(&file);
    f.save_batch(&out,&edits);
    let saved=Pack::open(&out);assert_eq!(saved.records(),f.records());
    for (start,bytes) in &edits{assert_eq!(&saved.read(*start,bytes.len()),bytes);}
    for &(id,_) in &items {
     let t=texture(&textures,id);
     for m in 0..t.chain.levels.len(){let r=t.read(&saved,m);fs::write(dest.join(format!("{id}-{m}.rgba")),&r.px).unwrap();}
     png(&dest.join(format!("{id}.png")),t.read(&saved,0));
    }
  }
 }
}
