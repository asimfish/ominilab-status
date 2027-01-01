(function () {
  "use strict";
  const select = document.querySelector("#experiment");
  const button = document.querySelector("#score");
  const status = document.querySelector("#status");
  const result = document.querySelector("#result");
  const report = document.querySelector("#report");
  const records = window.F4_REVIEWS;
  const initial = new URLSearchParams(location.search).get("experiment");
  let download;
  if (!records) { status.textContent = "未能读取实验清单，请刷新页面。"; return; }
  if (initial === "solgel") select.value = initial;

  function reset() {
    if (download) URL.revokeObjectURL(download);
    download = null;
    report.hidden = true;
    report.removeAttribute("href");
    result.textContent = "";
    const record = records[select.value];
    document.querySelector("#source").textContent = record.run + " · F4 " + record.tool + " · " +
      (record.status === "PREVIEW_FROM_SECTION_RUNS" ? "分段原生轨迹" : "原生脚本整链");
    status.textContent = "";
    button.disabled = false;
  }
  select.addEventListener("change", reset);
  reset();

  button.addEventListener("click", async function () {
    reset();
    button.disabled = true;
    select.disabled = true;
    const name = select.value;
    let worker;
    let timer;
    try {
      status.textContent = "正在校验评分输入包…";
      const response = await fetch("data/f4-review.zip");
      if (!response.ok) throw new Error("输入包下载失败");
      const pack = await response.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", pack);
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (hex !== records[name].pack_sha256) throw new Error("输入包指纹与登记记录不一致");
      status.textContent = "正在加载评分器并逐步复评…";
      const data = await new Promise(function (resolve, reject) {
        worker = new Worker("assets/f4-review-worker.js?v=" + encodeURIComponent(window.OL_BUILD || "dev"));
        worker.onmessage = event => event.data.error ? reject(new Error(event.data.error)) : resolve(event.data);
        worker.onerror = event => reject(new Error(event.message || "评分器启动失败"));
        timer = setTimeout(() => reject(new Error("评分超时，请重试")), 180000);
        worker.postMessage({ name, pack }, [pack]);
      });
      const scored = JSON.parse(data.raw);
      const headline = scored.chain.headline;
      result.textContent = "机器人步骤通过 " + headline.robot_passed_first_attempt + "，失败 " +
        headline.robot_failed_first_attempt + "，缺证 " + headline.robot_missing + "。";
      download = URL.createObjectURL(new Blob([data.raw], { type: "application/json" }));
      report.href = download;
      report.download = "F4_" + name + "_v0_3_4.json";
      report.hidden = false;
      status.textContent = "复评完成，" + scored.steps.length + " 行评分及汇总与登记结果一致。";
    } catch (error) {
      status.textContent = "复评失败。" + error.message;
    } finally {
      clearTimeout(timer);
      if (worker) worker.terminate();
      select.disabled = false;
      button.disabled = false;
    }
  });
})();
