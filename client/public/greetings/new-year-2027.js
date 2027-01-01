(() => {
  const share = document.getElementById("share");
  const status = document.getElementById("status");
  const download = document.querySelector("a[download]");
  const url = document.querySelector('meta[property="og:url"]').content;
  const title = document.querySelector('meta[property="og:title"]').content;
  let cardFile;
  fetch(download.href, {credentials:"same-origin"})
    .then(response => {if (!response.ok) throw Error("Image unavailable"); return response.blob();})
    .then(blob => {if (blob.type.startsWith("image/")) cardFile = new File([blob], download.download, {type:"image/jpeg"});})
    .catch(() => {});
  share.addEventListener("click", async () => {
    try {
      if (typeof navigator.share === "function") {
        if (cardFile && typeof navigator.canShare === "function" && navigator.canShare({files:[cardFile]})) {
          try {await navigator.share({title, files:[cardFile]}); return;}
          catch(error) {if (error.name === "AbortError") return;}
        }
        await navigator.share({title, url});
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(url);
        status.textContent = status.dataset.copied;
        return;
      }
    } catch(error) {if (error.name === "AbortError") return;}
    status.textContent = status.dataset.fallback;
  });
})();
