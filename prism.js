"use strict";
// Refract the same image that is painted behind the reader. Keep all controls
// in the DOM, above the sampled pixels; the material never warps text.
(() => {
  const lens=document.getElementById("previewLens"), stage=document.querySelector(".prism-stage");
  const image=new Image(), sample=document.createElement("canvas");
  const from=sample.getContext("2d",{willReadFrequently:true}), to=lens.getContext("2d");
  const opaque=matchMedia("(prefers-reduced-transparency: reduce)");
  if(!from||!to)return;
  let frame=0;
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});};
  function draw(){
    if(opaque.matches||!image.naturalWidth||!lens.clientWidth||!stage.clientWidth)return;
    const field=stage.getBoundingClientRect(), box=lens.getBoundingClientRect();
    const sw=stage.clientWidth, sh=stage.clientHeight;
    const x0=box.left-field.left-stage.clientLeft, y0=box.top-field.top-stage.clientTop;
    const scale=Math.min(1.5,devicePixelRatio||1,650/box.width);
    const width=Math.round(box.width*scale), height=Math.round(box.height*scale), margin=25;
    if(width<2||height<2)return;
    lens.width=width;lens.height=height;sample.width=width+margin*2;sample.height=height+margin*2;
    const cover=Math.max(sw/image.naturalWidth,sh/image.naturalHeight);
    const iw=image.naturalWidth*cover, ih=image.naturalHeight*cover;
    from.drawImage(image,((sw-iw)/2-x0)*scale+margin,((sh-ih)/2-y0)*scale+margin,iw*scale,ih*scale);
    const pixels=from.getImageData(0,0,sample.width,sample.height).data, result=to.createImageData(width,height);
    const at=(x,y)=>(y*sample.width+x)*4;
    for(let y=0,i=0;y<height;y++){
      const v=(y/(height-1))*2-1;
      for(let x=0;x<width;x++,i+=4){
        const u=(x/(width-1))*2-1;
        const rim=Math.pow(Math.max(Math.abs(v),Math.abs(u)),2.8);
        const sx=Math.round(x+margin-rim*(u*13+Math.sin(v*3.1)*3)*scale);
        const sy=Math.round(y+margin-rim*(v*12+Math.sin(u*4)*3)*scale);
        const spread=Math.round(rim*2*scale);
        result.data[i]=pixels[at(sx-spread,sy)];
        result.data[i+1]=pixels[at(sx,sy)+1];
        result.data[i+2]=pixels[at(sx+spread,sy)+2];
        result.data[i+3]=255;
      }
    }
    to.putImageData(result,0,0);
  }
  image.addEventListener("load",schedule);
  image.src="prism-field.svg";
  opaque.addEventListener("change",schedule);
  if("ResizeObserver" in window)new ResizeObserver(schedule).observe(stage);
  else window.addEventListener("resize",schedule);
})();
