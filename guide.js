// How every arrival guide works: ticks are remembered in the visitor's own browser, one list per base. The only copy.
// The page says which base it is: <script src="/guide.js" data-base="yokota"></script>, placed after the checklist.
(function(){
  const KEY = "arrival_checklist_" + document.currentScript.dataset.base;
  const items = Array.from(document.querySelectorAll(".checklist li[data-id]"));
  const box = (li) => li.querySelector(".check-input");
  let done = {};
  try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage blocked: ticks last until the page closes */ }

  function show(){
    items.forEach((li) => { const on = !!done[li.dataset.id]; box(li).checked = on; li.classList.toggle("done", on); });
    const n = items.filter((li) => done[li.dataset.id]).length;
    document.getElementById("progressLabel").textContent = n + " of " + items.length + " done";
    document.getElementById("progressFill").style.width = (items.length ? n / items.length * 100 : 0) + "%";
  }
  function save(){
    try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* storage blocked */ }
    show();
  }
  items.forEach((li) => box(li).addEventListener("change", () => {
    if(box(li).checked) done[li.dataset.id] = true; else delete done[li.dataset.id];
    save();
  }));
  document.getElementById("progressReset").addEventListener("click", () => { done = {}; save(); });
  show();
})();
