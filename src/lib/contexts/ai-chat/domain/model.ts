export type Message = Readonly<{ text: string; role: 'user' | 'assistant' }>;
export type Conversation = Readonly<{ id: string; messages: readonly Message[] }>;
