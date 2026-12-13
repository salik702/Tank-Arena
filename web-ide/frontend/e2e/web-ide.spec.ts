import { createHash } from "node:crypto";
import path from "node:path";

import { expect, test } from "@playwright/test";

const API = process.env.E2E_API_URL ?? "http://127.0.0.1:8000";
const SCREENSHOTS = path.join(__dirname, "screenshots");

test.describe.configure({ mode: "serial" });

test("Tank Arena web IDE: compile, verify, boot in v86, input, reset, stop, and reject a broken build", async ({
  page,
  request,
}) => {
  test.setTimeout(900_000);

  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const healthResponse = await request.get(`${API}/api/health`);
  test.skip(
    !healthResponse.ok(),
    "Backend is not running on " + API + "; start web-ide/backend first.",
  );
  const health = await healthResponse.json();
  test.skip(
    !health.assembler?.detected || !health.assembler?.output_dir_ready,
    "EMU8086 is not available on this machine.",
  );
  test.skip(!health.dos?.ready, "FreeDOS base image is not prepared.");

  await page.goto("/", { waitUntil: "load" });
  await expect(
    page.getByRole("button", { name: "Compile", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("ascii_tank_game.asm").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator(".monaco-editor").first()).toBeVisible({
    timeout: 60_000,
  });

  // ---------------------------------------------------------------- compile
  await page
    .getByRole("button", { name: "Compile", exact: true })
    .click();
  // The success notice is transient; the durable signal is the enabled Run
  // button plus the Build Info tab that is selected after a verified build.
  await expect(
    page.getByRole("button", { name: /^Run/ }).first(),
  ).toBeEnabled({ timeout: 600_000 });
  await expect(page.getByText("COM SHA-256")).toBeVisible();

  const jobsResponse = await request.get(`${API}/api/jobs`);
  expect(jobsResponse.ok()).toBeTruthy();
  const jobs = (await jobsResponse.json()) as {
    jobs: Array<{
      id: string;
      status: string;
      runnable: boolean;
      com_size: number | null;
      com_sha256: string | null;
      diagnostics: Array<{ severity: string; message: string; line: number | null }>;
    }>;
  };
  const build = jobs.jobs.find((job) => job.status === "success" && job.runnable);
  expect(build, "a successful runnable job").toBeTruthy();

  // ----------------------------------------------------------- COM artifact
  const comResponse = await request.get(`${API}/api/jobs/${build!.id}/program.com`);
  expect(comResponse.ok()).toBeTruthy();
  const com = await comResponse.body();
  expect(com.length).toBe(build!.com_size);
  expect(com.length).toBeGreaterThan(0);
  expect(com.length).toBeLessThanOrEqual(65535);
  expect(com.subarray(0, 2).toString("hex")).not.toBe("4d5a");
  const digest = createHash("sha256").update(com).digest("hex");
  expect(digest).toBe(build!.com_sha256);
  expect(build!.diagnostics.filter((item) => item.severity === "error")).toHaveLength(0);

  await page.getByRole("button", { name: "Build Info" }).click();
  await expect(page.getByText("COM SHA-256")).toBeVisible();
  await expect(page.getByText("program.com", { exact: false }).first()).toBeVisible();

  // ------------------------------------------------------------- boot in v86
  await page.getByRole("button", { name: /^Run/ }).first().click();
  const emulator = page.getByTestId("emulator-panel");
  const viewport = page.getByTestId("emulator-viewport");
  // The machine is running once FreeDOS programs a video mode. The game opens
  // on a text-mode menu, so this arrives before Mode 13h.
  await expect(page.getByTestId("emulator-status")).toHaveText("Running", {
    timeout: 150_000,
  });
  const canvas = viewport.locator("canvas");
  await expect(canvas).toBeVisible();
  const menuSize = await canvas.evaluate((element) => {
    const item = element as HTMLCanvasElement;
    return { width: item.width, height: item.height };
  });
  expect(menuSize).toEqual({ width: 720, height: 400 });
  await page.screenshot({
    path: path.join(SCREENSHOTS, "freedos-menu.png"),
    fullPage: false,
  });

  // Start the game from the menu; only then does it switch to VGA Mode 13h.
  // The menu appears after FreeDOS finishes AUTOEXEC, which v86 does not
  // expose as a milestone, so retry the selection until the video mode flips.
  await viewport.click({ position: { x: 60, y: 60 } });
  let inMode13 = false;
  for (let attempt = 0; attempt < 9 && !inMode13; attempt += 1) {
    await page.keyboard.press("1");
    await page.waitForTimeout(8_000);
    inMode13 = await canvas.evaluate((element) => {
      const item = element as HTMLCanvasElement;
      return item.width === 320 && item.height === 200;
    });
  }
  expect(inMode13, "game switched to VGA Mode 13h").toBe(true);
  await expect(emulator.getByText("VGA Mode 13h", { exact: false })).toBeVisible({
    timeout: 30_000,
  });
  const canvasSize = await canvas.evaluate((element) => {
    const item = element as HTMLCanvasElement;
    return { width: item.width, height: item.height };
  });
  expect(canvasSize).toEqual({ width: 320, height: 200 });
  await page.screenshot({
    path: path.join(SCREENSHOTS, "mode13h-running.png"),
    fullPage: false,
  });

  // --------------------------------------------------------------- keyboard
  await viewport.click({ position: { x: 60, y: 60 } });
  const captured = await page.evaluate(() => {
    const target = document.activeElement as HTMLElement | null;
    if (!target) return { captured: false, target: "none" };
    const event = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      code: "ArrowLeft",
      bubbles: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    return {
      captured: event.defaultPrevented,
      target: target.getAttribute("data-testid") ?? target.tagName,
    };
  });
  expect(captured.target).toBe("emulator-viewport");
  expect(captured.captured).toBe(true);

  // Pressing a real key must not reload the page or move focus away.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await page.waitForTimeout(500);

  // Clicking outside the screen must release the keyboard capture.
  await page.getByRole("button", { name: "Build Log" }).click();
  const released = await page.evaluate(() => {
    const target = document.activeElement as HTMLElement | null;
    if (!target) return false;
    const event = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      code: "ArrowLeft",
      bubbles: true,
      cancelable: true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(released).toBe(false);

  // ------------------------------------------------------------------ reset
  await viewport.click({ position: { x: 60, y: 60 } });
  await emulator.getByRole("button", { name: "Reset" }).click();
  // A reset destroys the 320x200 machine and cold-boots from the floppy again.
  // The text-mode menu proves the reboot completed; status follows it.
  await expect
    .poll(
      () =>
        canvas.evaluate((element) => {
          const item = element as HTMLCanvasElement;
          return { width: item.width, height: item.height };
        }),
      { timeout: 120_000 },
    )
    .toEqual({ width: 720, height: 400 });
  await expect(page.getByTestId("emulator-status")).toHaveText("Running", {
    timeout: 120_000,
  });
  await expect(canvas).toBeVisible();

  // ------------------------------------------------------------------- stop
  await emulator.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByTestId("emulator-status")).toHaveText("Stopped");
  await expect(page.getByText("Machine stopped", { exact: true })).toBeVisible();
  await expect(viewport.locator("canvas")).toHaveCount(0);

  // --------------------------------------------------- rejected broken build
  await page.locator(".monaco-editor").first().click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(
    "#make_COM#\nORG 100h\nMOV AX, BADREG\nTHIS IS NOT VALID\n",
  );
  await page
    .getByRole("button", { name: "Compile", exact: true })
    .click();
  await expect(page.getByText(/wrong parameters/).first()).toBeVisible({
    timeout: 120_000,
  });
  await expect(
    page.getByRole("button", { name: /^Run/ }).first(),
  ).toBeDisabled();
  await expect(page.getByTestId("emulator-status")).toHaveText("Stopped");
  await expect(viewport.locator("canvas")).toHaveCount(0);
  await expect(page.getByText(/no verified COM|Only a verified/i).first()).toBeVisible();

  expect(pageErrors, `uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
});
