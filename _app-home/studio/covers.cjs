/* Three localized open graph cards from the official icon set. */
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path');
const [site,out]=process.argv.slice(2);
const apps=JSON.parse(fs.readFileSync(path.join(site,'download/apps.json')));
async function main(){
  if(path.resolve(out)!==fs.realpathSync(out))throw Error('Local output directory required');
  const icons=await Promise.all(apps.map(a=>loadImage(path.join(site,a.page,'icon.png'))));
  for(const [lang,h1,h2,tag,caption] of [
    ['zh-hans','和朋友下盘棋，','随手学个新招。','游戏与工具','看教程，选应用，下载到手机'],
    ['zh-hant','和朋友下盤棋，','隨手學個新招。','遊戲與工具','看教學、選應用程式，下載到手機'],
    ['en','Find a game.','Learn a move.','Games & tools','Android apps and step-by-step guides']]){
    const c=createCanvas(1200,630),ctx=c.getContext('2d');
    const rect=(x,y,w,h,r,color)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()};
    const text=(s,x,y,size,col,weight=600)=>{
      ctx.font=weight+' '+size+'px "Avenir Next", "'+(lang==='zh-hant'?'Heiti TC':'Hiragino Sans GB')+'", "Arial", "Heiti TC"';
      ctx.fillStyle=col;ctx.fillText(s,x,y);
    };
    rect(0,0,1200,630,0,'#f6f5ec');rect(638,0,562,630,0,'#123b35');
    text('amao',65,92,50,'#13584a',800);text(' /  Android',206,92,30,'#56716b',500);
    text(h1,63,270,72,'#122f28',700);text(h2,63,367,72,'#122f28',700);
    rect(68,425,68,6,3,'#b25434');
    text(caption,65,496,27,'#38544b',500);
    text(icons.length+'  /  '+tag,65,560,26,'#9d492d');
    let i=0;
    for(let row=0;row<4;row++){
      const n=[3,4,3,3][row];
      for(let j=0;j<n;j++){
        const x=919+(j-(n-1)/2)*129,y=109+row*136;
        ctx.save();ctx.translate(x,y);ctx.rotate((i%3-1)*0.09);
        rect(-54,-54,108,108,26,'#fffef8');ctx.clip();
        if(icons[i])ctx.drawImage(icons[i],-54,-54,108,108);
        ctx.restore();i++;
      }
    }
    if (i!==icons.length) throw Error('Update the shelf for this catalog');
    fs.writeFileSync(path.join(out,'directory-'+lang+'.jpg'),c.toBuffer('image/jpeg',93));
  }
}
main().catch(e=>{console.error(e);process.exit(1)});
