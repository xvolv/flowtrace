export type TraceLocation = {
	file: string;
	line: number;
	column: number;
};

export type TraceEvent = {
	type: 'enter' | 'exit';
	name: string;
	input?: unknown;
	output?: unknown;
	location?: TraceLocation;
};

export type TraceNode = {
	name: string;
	input: unknown;
	output: unknown;
	location: TraceLocation | null;
	children: TraceNode[];
};

export const buildTraceTree = (events: TraceEvent[]): TraceNode | null => {
	const root: TraceNode = { name: 'root', input: null, output: null, location: null, children: [] };
	const stack: TraceNode[] = [root];

	for (const event of events) {
		if (event.type === 'enter') {
			const node: TraceNode = {
				name: event.name,
				input: event.input ?? null,
				output: null,
				location: event.location ?? null,
				children: []
			};
			stack[stack.length - 1].children.push(node);
			stack.push(node);
		} else if (event.type === 'exit') {
			const node = stack.pop();
			if (node && node.name === event.name) {
				node.output = event.output ?? null;
			}
		}
	}

	return root.children[0] ?? null;
};

export const createFakeTraceEvents = (): TraceEvent[] => [
	{
		type: 'enter',
		name: 'handleSubmit',
		input: { email: 'sal.com', password: '123456' },
		location: { file: 'src/extension.ts', line: 20, column: 1 }
	},
	{
		type: 'enter',
		name: 'validateFields',
		input: { email: 'sal.com' },
		location: { file: 'src/extension.ts', line: 24, column: 1 }
	},
	{
		type: 'enter',
		name: 'isEmailValid',
		input: 'sal.com',
		location: { file: 'src/extension.ts', line: 28, column: 1 }
	},
	{ type: 'exit', name: 'isEmailValid', output: false },
	{ type: 'exit', name: 'validateFields', output: false },
	{ type: 'exit', name: 'handleSubmit', output: null }
];
