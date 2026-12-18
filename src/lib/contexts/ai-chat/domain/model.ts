// SPDX-License-Identifier: Apache-2.0
/** Advisory messages carry text, not executable changes to plans or workout targets. */
export type Message = Readonly<{ text: string; role: 'user' | 'assistant' }>;
/** One chat with the AI advisor: its messages in order. */
export type Conversation = Readonly<{ id: string; messages: readonly Message[] }>;
