export const chatGptSelectors = {
  composer: [
    'textarea[placeholder*="Message"]',
    'textarea[data-testid="prompt-textarea"]',
    '[contenteditable="true"][data-testid="prompt-textarea"]',
    '[contenteditable="true"][role="textbox"]',
    'div[contenteditable="true"]'
  ],
  submit: [
    'button[data-testid="send-button"]',
    'button[aria-label*="Send"]',
    'button[aria-label*="send"]',
    'button:has(svg)'
  ],
  generating: [
    '[data-testid="stop-button"]',
    'button[aria-label*="Stop"]',
    'text=/Generating|Creating|Working/i'
  ],
  generatedImages: [
    'img[alt*="Generated"]',
    'img[src*="oaiusercontent"]',
    'img[src*="oaidalleapiprodscus"]'
  ]
} as const;
