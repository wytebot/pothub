import type { AndroidBuildRun } from './androidBuild';

/** Human-readable state for a GitHub Actions Android build run. */
export function runLabel(run: AndroidBuildRun): string;

/** APK/AAB target parsed from the workflow run title, or an em dash if absent. */
export function runOutput(run: AndroidBuildRun): string;

/** Release/debug build type parsed from the workflow run title, or an em dash if absent. */
export function runType(run: AndroidBuildRun): string;

/** Elapsed build time using the supplied clock for in-progress runs. */
export function runDuration(run: AndroidBuildRun, now?: number): string;
