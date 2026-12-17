// 試験で共通して使う小さな道具

export function openIframe(src = '../index.html') {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.style.width = '393px';
    iframe.style.height = '852px';
    iframe.style.border = '0';
    iframe.onload = () => {
      resolve({
        iframe,
        doc: iframe.contentDocument,
        win: iframe.contentWindow,
        close() { iframe.remove(); },
      });
    };
    iframe.onerror = (e) => {
      iframe.remove();
      reject(new Error('iframe の読み込みに失敗: ' + e));
    };
    iframe.src = src;
    document.body.appendChild(iframe);
  });
}
