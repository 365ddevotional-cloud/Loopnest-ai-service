(() => {
  const share = document.getElementById("share");
  const status = document.getElementById("status");
  const url = "https://365dailydevotional.com/new-year-2027.html";
  const title = "Happy New Year 2027 — The Year of Divine Ability";
  let cardFile;
  fetch("/greetings/new-year-2027.jpg", {credentials:"same-origin"})
    .then(response => {if (!response.ok) throw Error("Image unavailable"); return response.blob();})
    .then(blob => {if (blob.type.startsWith("image/")) cardFile = new File([blob], "365-Daily-Devotional-Happy-New-Year-2027.jpg", {type:"image/jpeg"});})
    .catch(() => {});
  share.addEventListener("click", async () => {
    const link = {title, text:"God is able! A free blessing from 365 Daily Devotional.", url};
    try {
      if (typeof navigator.share === "function") {
        if (cardFile && typeof navigator.canShare === "function" && navigator.canShare({files:[cardFile]})) {
          try {await navigator.share({title, files:[cardFile]}); return;}
          catch(error) {if (error.name === "AbortError") return;}
        }
        await navigator.share(link);
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(url);
        status.textContent = "Greeting link copied! Paste it into your message or download the card to share the image.";
        return;
      }
    } catch(error) {if (error.name === "AbortError") return;}
    status.textContent = "Use Download free card to save the image, or Share on WhatsApp to send the greeting link.";
  });
})();
