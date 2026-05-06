import { chromium } from "playwright";
import path from "path";

async function main() {
    const profileDir = path.resolve("./profiles/chatgpt");
    console.log("Launching Chromium with profile at:", profileDir);
    
    const context = await chromium.launchPersistentContext(profileDir, {
        channel: "msedge",
        headless: false,
        args: ["--disable-blink-features=AutomationControlled"],
        ignoreDefaultArgs: ["--enable-automation"],
        viewport: { width: 1440, height: 1000 }
    });

    const page = context.pages()[0] || await context.newPage();
    await page.goto("https://chatgpt.com");

    console.log("---------------------------------------------------");
    console.log("Browser is open! Please log in to ChatGPT manually.");
    console.log("Complete any CAPTCHA or onboarding screens.");
    console.log("You can close the browser window when you are done.");
    console.log("---------------------------------------------------");

    context.on('close', () => {
        console.log("Browser closed. Profile saved. Exiting...");
        process.exit(0);
    });
}

main().catch(console.error);
