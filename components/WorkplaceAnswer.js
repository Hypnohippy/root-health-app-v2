// Render only text and a small set of structural elements. Never inject model HTML.
function inline(text) {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g).map((part,i)=>{
    if(i%2===0)return part;
    return part[0]===part[1]?<strong key={i}>{part.slice(2,-2)}</strong>:<em key={i}>{part.slice(1,-1)}</em>;
  });
}
const cells=line=>line.replace(/^\||\|$/g,"").split("|").map(x=>x.trim());
const list=/^(?:([-*•+])|(\d+)[.)])\s+(.+)$/;
const heading=/^#{1,6}\s+(.+)$/;
const boldLine=/^\*\*([^*]+)\*\*:?$/;
export default function WorkplaceAnswer({content=""}){
  const lines=content.split(/\r?\n/).map(x=>x.trim());
  const blocks=[];
  const tableAt=i=>lines[i]?.includes("|")&&lines[i+1]?.includes("|")&&
    cells(lines[i+1]).every(x=>/^:?-{3,}:?$/.test(x))&&cells(lines[i]).length===cells(lines[i+1]).length;
  for(let i=0;i<lines.length;){
    const key=i,line=lines[i++];
    if(!line||/^(-{3,}|\*{3,})$/.test(line))continue;
    const title=line.match(heading)||line.match(boldLine);
    if(tableAt(key)){
      const labels=cells(line),rows=[];
      i++;
      while(lines[i]?.includes("|")&&cells(lines[i]).length===labels.length)rows.push(cells(lines[i++]));
      const cell={padding:"9px 12px",textAlign:"left",verticalAlign:"top",borderBottom:"1px solid #cad9cf"};
      blocks.push(<div key={key} style={{overflowX:"auto",maxWidth:"100%"}}>
        <table style={{borderCollapse:"collapse",width:"100%",fontSize:"0.96em"}}>
          <thead style={{background:"#dbe8df",color:"#203d30"}}><tr>{labels.map((v,j)=><th key={j} scope="col" style={cell}>{inline(v)}</th>)}</tr></thead>
          <tbody>{rows.map((row,k)=><tr key={k}>{row.map((v,j)=><td key={j} style={cell}>{inline(v)}</td>)}</tr>)}</tbody>
        </table></div>);
    }else if(title){
      blocks.push(<h3 key={key} style={{fontSize:"1.13em",color:"#234533",lineHeight:1.35,margin:blocks.length?"8px 0 0":0}}>{inline(title[1])}</h3>);
    }else if(list.test(line)){
      const first=line.match(list),Tag=first[2]?"ol":"ul",items=[first[3]];
      while(lines[i]&&list.test(lines[i])&&!!lines[i].match(list)[2]===!!first[2])items.push(lines[i++].match(list)[3]);
      blocks.push(<Tag key={key} start={first[2]?Number(first[2]):undefined} style={{margin:0,paddingLeft:"1.45em",listStyleType:first[2]?"decimal":"disc"}}>
        {items.map((v,j)=><li key={j} style={{marginBottom:5}}>{inline(v)}</li>)}</Tag>);
    }else blocks.push(<p key={key} style={{margin:0}}>{inline(line)}</p>);
  }
  return <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr)",gap:12,lineHeight:1.65,overflowWrap:"anywhere",whiteSpace:"normal",minWidth:0}}>{blocks}</div>;
}
