(async function () {
  const status = document.getElementById("review-status");
  const frame = document.getElementById("review");
  try {
    const response = await fetch("data/f1/direction29.review");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const page = await response.text();
    if (!page.includes('id="template"')) throw new Error("复核数据缺失");
    frame.srcdoc = page;
    frame.hidden = false;
    status.hidden = true;
  } catch (error) {
    status.textContent = "加载失败，请重新登录后刷新页面。" + error.message;
  }
})();
