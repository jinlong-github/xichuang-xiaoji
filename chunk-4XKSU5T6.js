import{a as o,b as l,c as d}from"./chunk-4RLDT6C7.js";import"./chunk-ZAYRBV4T.js";import"./chunk-5O5HSOZO.js";var p=`<div class="room-grid companion-grid">
  <section class="room-card pet-card" aria-labelledby="pet-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">\u2661</span>
      <div><p class="room-kicker" translate="no">LITTLE TANGTANG</p>
        <h2 id="pet-heading" data-english-text="Our little cat">\u5171\u540C\u5BA0\u7269 \xB7 \u7CD6\u7CD6</h2></div>
    </header>
    <p class="room-description" data-english-text="Care at your own pace. No missed-day penalty.">
      \u4E0D\u7528\u6BCF\u5929\u6253\u5361\uFF0C\u4E5F\u4E0D\u4F1A\u56E0\u4E3A\u5FD9\u788C\u800C\u6389\u7EA7\u3002\u4E00\u8D77\u6162\u6162\u966A\u5B83\u957F\u5927\u3002</p>
    <div class="pet-art" data-level="1"></div>
    <div class="pet-metrics">
      <span data-english-text="Growth level">\u6210\u957F\u9636\u6BB5</span><strong data-pet-level>\u2014</strong>
      <span data-english-text="Shared care">\u5171\u540C\u966A\u4F34</span><strong data-pet-count>\u2014</strong>
    </div>
    <progress max="3" value="0" aria-label="\u6210\u957F\u8FDB\u5EA6" data-english-label="Growth progress"></progress>
    <p class="pet-last" data-pet-last></p>
    <div class="room-actions">
      <button class="button" type="button" data-care="feed" data-english-text="Feed">\u5582\u98DF</button>
      <button class="button secondary" type="button" data-care="pet"
        data-english-text="Pet">\u6478\u6478</button>
      <button class="button secondary" type="button" data-care="play"
        data-english-text="Play">\u966A\u5B83\u73A9</button>
      <button class="text-button" type="button" data-shared-refresh
        data-english-text="Sync">\u540C\u6B65</button>
    </div>
    <p class="room-status" role="status" data-shared-status></p>
  </section>
  <section class="room-card signal-card" aria-labelledby="signal-heading">
    <header class="room-card-header">
      <span class="room-sticker" aria-hidden="true">\u2726</span>
      <div><p class="room-kicker" translate="no">ACROSS THE DISTANCE</p>
        <h2 id="signal-heading" data-english-text="Thinking of you">\u6B64\u523B\u60F3\u4F60</h2></div>
    </header>
    <p class="room-description" data-english-text="Send a little feeling across the distance.">
      \u4E0D\u5728\u8EAB\u8FB9\u65F6\uFF0C\u4E5F\u53EF\u4EE5\u8BA9\u5BF9\u65B9\u77E5\u9053\uFF1A\u4ECA\u5929\u6709\u60F3\u5230\u4F60\u3002</p>
    <p data-signal-denied data-english-text="Only the two partner accounts may send signals.">
      \u5FC3\u52A8\u4FE1\u53F7\u4EC5\u9650\u4E24\u4E2A\u5DF2\u7ED1\u5B9A\u7684\u60C5\u4FA3\u8D26\u6237\u3002</p>
    <div data-signal-member hidden>
      <div class="signal-receive">
        <span data-english-text="Latest from your partner">\u5BF9\u65B9\u6700\u65B0\u7684\u5FC3\u610F</span>
        <strong data-signal-received></strong>
      </div>
      <div class="signal-actions">
        <button class="button secondary" type="button" data-signal="miss"
          data-english-text="Miss you \u2661">\u60F3\u4F60 \u2661</button>
        <button class="button secondary" type="button" data-signal="hug"
          data-english-text="Hug">\u7ED9\u4F60\u62B1\u62B1</button>
        <button class="button secondary" type="button" data-signal="kiss"
          data-english-text="Kiss">\u4EB2\u4EB2\u4F60</button>
        <button class="button secondary" type="button" data-signal="goodnight"
          data-english-text="Good night">\u665A\u5B89\u597D\u68A6</button>
      </div>
      <p class="signal-sent" data-signal-sent></p>
      <button class="text-button" type="button" data-shared-refresh
        data-english-text="Sync signals">\u540C\u6B65\u5FC3\u610F</button>
      <p class="room-status" role="status" data-shared-status></p>
    </div>
  </section>
</div>`;var m=`<img class="pet-photo" src="assets/pet-photo.webp" width="155" height="102"
  alt="\u865A\u6784\u5BA0\u7269\u7CD6\u7CD6" data-english-alt="Fictional cat Tangtang">`,v={feed:["\u5582\u4E86\u7CD6\u7CD6","fed the cat"],pet:["\u6478\u6478\u7CD6\u7CD6","petted the cat"],play:["\u966A\u7CD6\u7CD6\u73A9","played with the cat"]},f={miss:["\u60F3\u4F60 \u2661","Missing you \u2661"],hug:["\u7ED9\u4F60\u62B1\u62B1","A little hug"],kiss:["\u4EB2\u4EB2\u4F60","A little kiss"],goodnight:["\u665A\u5B89\u597D\u68A6","Sweet dreams"]};function y(t,e,a){let n=t.querySelector("[data-shared-status]");o(n,...e.message||(e.busy?["\u6B63\u5728\u540C\u6B65\u2026","Syncing\u2026"]:a))}function S(t,e,a){let n=t.querySelector(".pet-art");n.dataset.level=String(e?.level||1),t.querySelector("[data-pet-count]").textContent=e?.count??"\u2014",t.querySelector("[data-pet-level]").textContent=e?.level??"\u2014";let i=e?.level||1,s=[3,10,20,20][i-1],c=t.querySelector("progress");c.max=s,c.value=Math.min(e?.count||0,s);let b=t.querySelector("[data-pet-last]"),r=v[e?.last];o(b,r?e.by+" "+r[0]:"\u4E00\u8D77\u7167\u987E\u8FD9\u53EA\u7CD6\u7CD6\u5427\u3002",r?e.by+" "+r[1]:"Let's take care of our cat.");let u=e&&e.now<e.readyAt;for(let h of t.querySelectorAll("[data-care]"))h.disabled=!a.editable||a.busy||u;y(t,a,u?["\u7CD6\u7CD6\u6B63\u5728\u4F11\u606F\u2026","Tangtang is resting\u2026"]:!a.editable&&e?["\u5F53\u524D\u4E3A\u53EA\u8BFB\u3002","Read-only access."]:["",""])}function g(t,e,a){let n=f[e?.kind];o(t,n?n[0]+" \xB7 "+l(e.sentAt):a[0],n?n[1]+" \xB7 "+l(e.sentAt):a[1])}function x(t,e,a){t.querySelector("[data-signal-member]").hidden=!a.member,t.querySelector("[data-signal-denied]").hidden=a.member,g(t.querySelector("[data-signal-received]"),e?.received,["\u6682\u65F6\u6CA1\u6709\u65B0\u7684\u5FC3\u52A8\u4FE1\u53F7","No signal yet"]),g(t.querySelector("[data-signal-sent]"),e?.sent,["\u8FD8\u6CA1\u6709\u5BC4\u51FA\u4FE1\u53F7","You haven't sent a signal"]);let n=e?.sent&&e.now<e.sent.sentAt+8e3;for(let s of t.querySelectorAll("[data-signal]"))s.disabled=!e?.ready||!a.editable||a.busy||n;let i=e&&!e.ready?["\u7B49\u5F85\u5BF9\u65B9\u7ED1\u5B9A\u5E76\u542F\u7528\u8D26\u53F7\u3002","Waiting for your partner."]:n?["\u5FC3\u610F\u5DF2\u5BC4\u51FA\uFF0C\u7A0D\u540E\u53EF\u4EE5\u518D\u53D1\u9001\u3002","Sent. You can send again shortly."]:["",""];y(t,a,i)}function k(t){t.querySelector(".pet-art").innerHTML=m;let e=d({root:t,path:"/api/room/pet",field:"pet",render:(a,n)=>S(t,a,n)});for(let a of t.querySelectorAll("[data-care]"))a.addEventListener("click",()=>e.put({action:a.dataset.care}));t.querySelector("[data-shared-refresh]").addEventListener("click",e.sync)}function q(t){let e=d({root:t,path:"/api/room/signal",field:"signal",partnerOnly:!0,permission:"notesCreate",render:(a,n)=>x(t,a,n)});for(let a of t.querySelectorAll("[data-signal]"))a.addEventListener("click",()=>e.put({kind:a.dataset.signal}));t.querySelector("[data-shared-refresh]").addEventListener("click",e.sync)}function L(t){!t||t.dataset.mounted||(t.dataset.mounted="true",t.innerHTML=p,k(t.querySelector(".pet-card")),q(t.querySelector(".signal-card")))}export{L as mountCompanion};
