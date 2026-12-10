/* Panamby V38: somente interações visuais e atalhos de navegação. */
(()=>{"use strict";
 document.addEventListener("click",event=>{
   const btn=event.target.closest("button");
   if(!btn)return;
   const target=btn.getAttribute("data-go-tab");
   if(target){
     const nav=document.querySelector('.nav[data-tab="'+target+'"]');
     if(nav)nav.click();
   }
   if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
   if(btn.disabled || btn.closest("#crm-auth-gate"))return;
   const box=btn.getBoundingClientRect();
   if(!box.width||!box.height)return;
   const dot=document.createElement("span");
   dot.className="v38-ripple";dot.setAttribute("aria-hidden","true");
   const size=Math.max(box.width,box.height)*2.2;
   dot.style.width=dot.style.height=size+"px";
   dot.style.left=(event.clientX-box.left)+"px";
   dot.style.top=(event.clientY-box.top)+"px";
   btn.appendChild(dot);
   dot.addEventListener("animationend",()=>dot.remove(),{once:true});
   setTimeout(()=>dot.remove(),1000);
 },false);
})();
