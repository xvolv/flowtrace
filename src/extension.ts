// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as net from 'net';
import { buildTraceTree, createFakeTraceEvents, TraceEvent } from './traceProvider';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
	let currentPanel: vscode.WebviewPanel | null = null;
	let liveEvents: TraceEvent[] = [];
	let liveMode = false;
	let server: net.Server | null = null;

	// Use the console to output diagnostic information (console.log) and errors (console.error)
	// This line of code will only be executed once when your extension is activated
	console.log('Congratulations, your extension "flowtrace" is now active!');

	// The command has been defined in the package.json file
	// Now provide the implementation of the command with registerCommand
	// The commandId parameter must match the command field in package.json
const disposable = vscode.commands.registerCommand('flowtrace.helloWorld', async () => {
		// Create and show a new webview
		const panel = vscode.window.createWebviewPanel(
			'flowtrace', // internal id
			'FlowTrace', // visible title
			vscode.ViewColumn.One, // show in first column
			{
				enableScripts: true,
				retainContextWhenHidden: true
			} // webview options
		);
		currentPanel = panel;

		const traceFileName = 'flowtrace.trace.json';
		const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
		const basePath = workspaceFolder ? workspaceFolder.uri.fsPath : context.extensionPath;
		let resolvedTraceFilePath: string | null = null;

		const resolveTraceFilePath = async () => {
			if (resolvedTraceFilePath && fs.existsSync(resolvedTraceFilePath)) {
				return resolvedTraceFilePath;
			}

			const rootCandidate = path.join(basePath, traceFileName);
			if (fs.existsSync(rootCandidate)) {
				resolvedTraceFilePath = rootCandidate;
				return resolvedTraceFilePath;
			}

			const found = await vscode.workspace.findFiles(`**/${traceFileName}`, '**/node_modules/**', 1);
			if (found.length > 0) {
				resolvedTraceFilePath = found[0].fsPath;
				return resolvedTraceFilePath;
			}

			return null;
		};

		const loadTraceFromFile = async (): Promise<TraceEvent[] | null> => {
			try {
				const filePath = await resolveTraceFilePath();
				if (!filePath || !fs.existsSync(filePath)) {
					return null;
				}
				const raw = fs.readFileSync(filePath, 'utf-8');
				const parsed = JSON.parse(raw);
				if (!Array.isArray(parsed)) {
					return null;
				}
				return parsed as TraceEvent[];
			} catch {
				return null;
			}
		};

		const traceEvents = (await loadTraceFromFile()) ?? createFakeTraceEvents();
		const trace = buildTraceTree(traceEvents);

		// Set HTML content from webview/index.html
		const htmlPath = path.join(context.extensionPath, 'webview', 'index.html');
		panel.webview.html = fs.readFileSync(htmlPath, 'utf-8');

		panel.webview.onDidReceiveMessage(async (message) => {
			if (message && message.type === 'openSource') {
				const file = String(message.file || '');
				const line = Number(message.line || 1);
				const column = Number(message.column || 1);

				if (file) {
					const directPath = path.join(basePath, file);
					let targetUri: vscode.Uri | null = null;

					if (fs.existsSync(directPath)) {
						targetUri = vscode.Uri.file(directPath);
					} else {
						const found = await vscode.workspace.findFiles(`**/${file}`, '**/node_modules/**', 1);
						if (found.length > 0) {
							targetUri = found[0];
						}
					}

					if (targetUri) {
						const position = new vscode.Position(Math.max(0, line - 1), Math.max(0, column - 1));
						vscode.window.showTextDocument(targetUri, { selection: new vscode.Range(position, position) });
					}
				}
			}
		});

		// Send initial trace data to the webview
		if (trace) {
			panel.webview.postMessage({ type: 'trace', payload: trace });
		}

		const watcher = vscode.workspace.createFileSystemWatcher(`**/${traceFileName}`);
		const refreshTrace = async () => {
			if (liveMode) {
				return;
			}
			const nextEvents = await loadTraceFromFile();
			if (!nextEvents) {
				return;
			}
			const nextTrace = buildTraceTree(nextEvents);
			if (nextTrace) {
				panel.webview.postMessage({ type: 'trace', payload: nextTrace });
			}
		};
		watcher.onDidChange(refreshTrace);
		watcher.onDidCreate(refreshTrace);
		context.subscriptions.push(watcher);

		const saveSubscription = vscode.workspace.onDidSaveTextDocument((doc) => {
			if (doc.fileName.endsWith(traceFileName)) {
				void refreshTrace();
			}
		});
		context.subscriptions.push(saveSubscription);

		const pollIntervalMs = 1000;
		const interval = setInterval(() => void refreshTrace(), pollIntervalMs);
		panel.onDidDispose(() => clearInterval(interval));
	});

	context.subscriptions.push(disposable);

	// Start a lightweight TCP server for live trace streaming (JSON lines)
	const startServer = () => {
		if (server) {
			return;
		}
		server = net.createServer((socket) => {
			let buffer = '';
			socket.on('data', (chunk) => {
				buffer += chunk.toString();
				let index = buffer.indexOf('\n');
				while (index !== -1) {
					const line = buffer.slice(0, index).trim();
					buffer = buffer.slice(index + 1);
					if (line) {
						try {
							const payload = JSON.parse(line);
							liveMode = true;
							if (payload && payload.type === 'reset') {
								liveEvents = [];
							} else if (Array.isArray(payload)) {
								liveEvents.push(...(payload as TraceEvent[]));
							} else if (payload && payload.type === 'events' && Array.isArray(payload.events)) {
								liveEvents.push(...(payload.events as TraceEvent[]));
							} else if (payload && (payload.type === 'enter' || payload.type === 'exit')) {
								liveEvents.push(payload as TraceEvent);
							}

							const trace = buildTraceTree(liveEvents);
							if (trace && currentPanel) {
								currentPanel.webview.postMessage({ type: 'trace', payload: trace });
							}
						} catch {
							// ignore malformed lines
						}
					}
					index = buffer.indexOf('\n');
				}
			});
		});

		server.listen(3847, '127.0.0.1');
		context.subscriptions.push({ dispose: () => server?.close() });
	};

	startServer();
}

// This method is called when your extension is deactivated
export function deactivate() {}
