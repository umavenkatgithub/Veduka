(() => {
  const style = document.createElement("style");
  style.textContent = `
    #veduka-ai-launch{position:fixed;right:22px;bottom:22px;z-index:80;border:0;border-radius:999px;padding:13px 18px;background:#90213e;color:#fff;font:600 14px inherit;box-shadow:0 8px 28px #35101c38;cursor:pointer}
    #veduka-ai-panel{position:fixed;right:20px;bottom:82px;z-index:81;width:min(390px,calc(100vw - 28px));height:min(570px,calc(100dvh - 115px));background:#fff;border:1px solid #eadde0;border-radius:20px;box-shadow:0 18px 60px #24131d30;display:none;grid-template-rows:auto 1fr auto;color:#29232a;overflow:hidden}
    #veduka-ai-panel.open{display:grid}#veduka-ai-head{padding:15px 17px;background:#90213e;color:#fff;display:flex;align-items:center;justify-content:space-between}
    #veduka-ai-head strong{font-size:15px}#veduka-ai-head small{display:block;opacity:.82;margin-top:3px}
    #veduka-ai-close{background:transparent;border:0;color:#fff;font-size:23px;cursor:pointer}
    #veduka-ai-log{padding:15px;overflow:auto;display:flex;flex-direction:column;gap:10px;background:#fffaf8}
    .veduka-ai-msg{max-width:90%;padding:10px 12px;border-radius:14px;font-size:13px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}
    .veduka-ai-msg.bot{align-self:flex-start;background:#f1e9e9}.veduka-ai-msg.user{align-self:flex-end;background:#90213e;color:#fff}
    #veduka-ai-form{padding:12px;border-top:1px solid #eee5e6;display:flex;gap:8px;background:white}
    #veduka-ai-input{flex:1;min-width:0;resize:none;max-height:100px;border:1px solid #ded2d5;border-radius:12px;padding:10px;font:inherit;font-size:13px}
    #veduka-ai-send{border:0;border-radius:12px;padding:0 15px;background:#90213e;color:white;font-weight:600;cursor:pointer}
    #veduka-ai-send:disabled{opacity:.55;cursor:wait}
    #veduka-ai-note{padding:0 14px 10px;background:white;color:#776b70;font-size:10px}
    @media(max-width:520px){#veduka-ai-launch{right:14px;bottom:14px}#veduka-ai-panel{right:10px;bottom:72px;width:calc(100vw - 20px);height:min(620px,calc(100dvh - 90px))}}
  `;
  document.head.append(style);
  const launch=document.createElement("button");
  launch.id="veduka-ai-launch";launch.type="button";launch.textContent="✦ Ask Veduka AI";
  launch.setAttribute("aria-label","Open Veduka AI event planner");
  const panel=document.createElement("section");panel.id="veduka-ai-panel";panel.setAttribute("aria-label","Veduka AI event planner");
  panel.innerHTML='<div id="veduka-ai-head"><div><strong>Veduka AI Planner</strong><small>Plan your celebration, one step at a time</small></div><button id="veduka-ai-close" type="button" aria-label="Close">×</button></div><div id="veduka-ai-log" aria-live="polite"><div class="veduka-ai-msg bot">Namaste! I can help you plan your event, estimate a budget and organise the next steps. What are you celebrating?</div></div><form id="veduka-ai-form"><textarea id="veduka-ai-input" rows="1" maxlength="3000" placeholder="Tell me about your event…" required></textarea><button id="veduka-ai-send" type="submit">Send</button></form><div id="veduka-ai-note">AI suggestions are estimates. Verify vendors, prices and availability in Veduka before booking.</div>';
  document.body.append(launch,panel);
  const log=panel.querySelector("#veduka-ai-log"),form=panel.querySelector("#veduka-ai-form"),input=panel.querySelector("#veduka-ai-input"),send=panel.querySelector("#veduka-ai-send");
  const history=[];
  const add=(text,role)=>{const el=document.createElement("div");el.className="veduka-ai-msg "+(role==="assistant"?"bot":"user");el.textContent=text;log.append(el);log.scrollTop=log.scrollHeight;};
  const context=()=>{const f=document.querySelector("#search");let v={};if(f){const d=new FormData(f);v={event:d.get("event")||"",date:d.get("date")||"",slot:d.get("slot")||"",guests:Number(d.get("guests"))||null,budgetINR:Number(String(d.get("budget")||"").replaceAll(",",""))||null,area:d.get("area")||""};}const c=document.querySelector('[aria-label="Choose a city"]');v.city=c?.selectedOptions?.[0]?.textContent?.split(" · ")[0]||"";return v;};
  launch.addEventListener("click",()=>{panel.classList.toggle("open");if(panel.classList.contains("open"))input.focus();});
  panel.querySelector("#veduka-ai-close").addEventListener("click",()=>panel.classList.remove("open"));
  form.addEventListener("submit",async e=>{e.preventDefault();const message=input.value.trim();if(!message||send.disabled)return;add(message,"user");history.push({role:"user",content:message});input.value="";send.disabled=true;send.textContent="…";
    try{const r=await fetch("/ai",{method:"POST",headers:{"Content-Type":"application/json","X-Event":"1"},body:JSON.stringify({message,history:history.slice(0,-1),context:context()})});const data=await r.json();if(!r.ok)throw new Error(data.error||"AI request failed");add(data.answer,"assistant");history.push({role:"assistant",content:data.answer});if(history.length>12)history.splice(0,2);}
    catch(err){add(err.message||"Could not reach the AI planner.","assistant");}
    finally{send.disabled=false;send.textContent="Send";input.focus();}
  });
})();
