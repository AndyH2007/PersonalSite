const emailAddress = document.querySelector('footer .copy-email').textContent.trim();
const copyStatus = document.querySelector('#copy-status');
let dismissCopyStatus;

async function copyEmail() {
  let copied = false;
  try {
    await navigator.clipboard.writeText(emailAddress);
    copied = true;
  } catch {
    // Some browsers restrict the Clipboard API on local files.
    const field = document.createElement('textarea');
    const previousFocus = document.activeElement;
    field.value = emailAddress;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;left:-9999px';
    document.body.append(field);
    field.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      // Leave the address available to select manually.
    } finally {
      field.remove();
      previousFocus?.focus({preventScroll:true});
    }
  }
  clearTimeout(dismissCopyStatus);
  copyStatus.classList.toggle('manual', !copied);
  copyStatus.textContent = copied ? 'Copied to clipboard' : emailAddress;
  dismissCopyStatus = setTimeout(() => {
    copyStatus.textContent = '';
    copyStatus.classList.remove('manual');
  }, copied ? 2000 : 8000);
}

document.querySelectorAll('.copy-email').forEach(button => {
  button.addEventListener('click', copyEmail);
});
