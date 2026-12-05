/**
 * Standalone Print Helper Utility
 * Solves blocked iframe print issues by opening an isolated print window,
 * copying active styles & Tailwind declarations, applying print color rules,
 * and cleanly invoking the native print dialog.
 */

export interface PrintElementOptions {
  pageSize?: string;
  pageMargin?: string;
  customStyles?: string;
}

export function printElement(
  elementId: string,
  pageTitle: string = 'Document',
  options?: PrintElementOptions
): void {
  const targetElement = document.getElementById(elementId);
  if (!targetElement) {
    console.warn(`[printElement] Target element with ID "${elementId}" not found.`);
    window.print();
    return;
  }

  // Detect if target contains admit-page-sheet or seat-plan-page for specialized A4 portrait print
  const hasAdmitSheets = targetElement.querySelector('.admit-page-sheet') !== null || targetElement.classList.contains('admit-page-sheet');
  const hasSeatPlanSheets = targetElement.querySelector('.seat-plan-page') !== null || targetElement.classList.contains('seat-plan-page');

  let defaultPageSize = 'auto';
  let defaultPageMargin = '10mm';
  if (hasAdmitSheets) {
    defaultPageSize = 'A4 portrait';
    defaultPageMargin = '6mm 8mm';
  } else if (hasSeatPlanSheets) {
    defaultPageSize = 'A4 portrait';
    defaultPageMargin = '6mm 7mm';
  }

  const targetPageSize = options?.pageSize || defaultPageSize;
  const targetPageMargin = options?.pageMargin || defaultPageMargin;

  // Gather all active stylesheets, styles, and link tags from document.head
  const headElements = document.head.querySelectorAll('style, link[rel="stylesheet"]');
  let clonedStylesHtml = '';
  headElements.forEach(el => {
    clonedStylesHtml += el.outerHTML + '\n';
  });

  // Inject print-specific formatting rules
  const printSpecificStyles = `
    <style id="print-isolated-overrides">
      @page {
        size: ${targetPageSize};
        margin: ${targetPageMargin} !important;
      }
      *, *::before, *::after {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
        box-sizing: border-box;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      }
      /* Hide action buttons and non-printable elements */
      .no-print,
      button,
      [role="button"],
      input,
      select,
      textarea,
      [data-no-print] {
        display: none !important;
      }
      /* Ensure full width and proper document centering */
      .print-isolated-container {
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        background: #ffffff;
      }
      ${options?.customStyles || ''}
    </style>
  `;


  const printableHtml = targetElement.outerHTML;

  const fullDocumentHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${pageTitle}</title>
  ${clonedStylesHtml}
  ${printSpecificStyles}
</head>
<body class="bg-white text-slate-900 p-0 m-0">
  <div class="print-isolated-container">
    ${printableHtml}
  </div>
</body>
</html>`;

  // Attempt to open an isolated popup window
  try {
    const printWindow = window.open(
      '',
      '_blank',
      'width=920,height=900,menubar=no,toolbar=no,location=no,status=no,titlebar=no,scrollbars=yes'
    );

    if (printWindow && !printWindow.closed) {
      printWindow.document.open();
      printWindow.document.write(fullDocumentHtml);
      printWindow.document.close();

      const executePrint = () => {
        try {
          printWindow.focus();
          printWindow.print();
        } catch (printErr) {
          console.warn('[printElement] Popup print invocation error:', printErr);
        } finally {
          setTimeout(() => {
            try {
              printWindow.close();
            } catch {
              // Ignore popup close exceptions
            }
          }, 500);
        }
      };

      // Wait for resources/styles to settle before triggering print
      if (printWindow.document.readyState === 'complete') {
        setTimeout(executePrint, 350);
      } else {
        printWindow.onload = () => setTimeout(executePrint, 350);
        // Fallback timer if onload does not trigger
        setTimeout(executePrint, 800);
      }
      return;
    }
  } catch (windowOpenErr) {
    console.warn('[printElement] window.open failed or blocked, proceeding to fallback:', windowOpenErr);
  }

  // Fallback for sandboxed iframes where window.open is disallowed or blocked
  try {
    const hiddenIframe = document.createElement('iframe');
    hiddenIframe.style.position = 'fixed';
    hiddenIframe.style.right = '0';
    hiddenIframe.style.bottom = '0';
    hiddenIframe.style.width = '0';
    hiddenIframe.style.height = '0';
    hiddenIframe.style.border = '0';
    hiddenIframe.style.opacity = '0';
    hiddenIframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hiddenIframe);

    const iframeDoc = hiddenIframe.contentWindow?.document;
    if (iframeDoc) {
      iframeDoc.open();
      iframeDoc.write(fullDocumentHtml);
      iframeDoc.close();

      setTimeout(() => {
        try {
          hiddenIframe.contentWindow?.focus();
          hiddenIframe.contentWindow?.print();
        } catch (iframeErr) {
          console.warn('[printElement] Iframe print fallback failed, using window.print():', iframeErr);
          window.print();
        } finally {
          setTimeout(() => {
            try {
              document.body.removeChild(hiddenIframe);
            } catch {
              // ignore
            }
          }, 3000);
        }
      }, 400);
      return;
    }
  } catch (iframeSetupErr) {
    console.warn('[printElement] Iframe creation failed:', iframeSetupErr);
  }

  // Ultimate fallback
  window.print();
}
