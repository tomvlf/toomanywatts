// SPDX-License-Identifier: Apache-2.0
/**
 * @file What pages may know about the chat.
 */

export { DEFAULT_AI_MODEL } from '../domain/model';
export type {
	AiConnection,
	AdvisorPart,
	AskOptions,
	AttachmentRef,
	Conversation,
	CreatePlanCommand,
	Message,
	Proposal,
	ProposalOutcome,
	RevisePlanCommand,
	Sent
} from '../domain/model';
export type { ChatRepository, UndoChange } from '../domain/ports';
export { splitAnswer } from './answer';
export { chatHistory, chatTitle } from './history';
