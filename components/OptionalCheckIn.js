import {optionalMeasures} from "../lib/checkInPriorities.js";

export default function OptionalCheckIn({answers,onChange,styles}){
  return <details style={styles.question}>
    <summary style={{...styles.questionLabel,cursor:"pointer"}}>Work and daily life (optional)</summary>
    <p style={styles.helpText}>0 = no difficulty · 10 = extreme difficulty. Skip any question.</p>
    <div style={{...styles.questionStack,gridTemplateColumns:"minmax(0,1fr)"}}>
      {optionalMeasures.map(({key,question})=><label key={key} style={{...styles.questionTop,flexWrap:"wrap"}}>
        <span style={{...styles.questionLabel,flex:"1 1 190px",overflowWrap:"anywhere"}}>{question}</span>
        <select style={{font:"inherit",padding:8,borderRadius:12,maxWidth:"100%",color:"#263e32",background:"white"}}
          value={answers[key]??""} onChange={event=>{
            const next={...answers}, value=event.target.value;
            if(value==="")delete next[key];
            else next[key]=value==="na"?value:Number(value);
            onChange(next);
          }}>
          <option value="">Skip</option>
          <option value="na">Not applicable</option>
          {Array.from({length:11},(_,i)=><option key={i} value={i}>{i}</option>)}
        </select>
      </label>)}
    </div>
  </details>;
}
