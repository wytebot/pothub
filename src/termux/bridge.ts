import { registerPlugin } from '@capacitor/core';

export interface TermuxCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  errorCode?: number;
  errorMessage?: string;
}

export interface TermuxBridgePlugin {
  runCommand(options: { command: string; workingDirectory?: string }): Promise<TermuxCommandResult>;
}

export const TermuxBridge = registerPlugin<TermuxBridgePlugin>('TermuxBridge');
