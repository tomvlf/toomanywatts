import type { LlmGateway } from '../../domain/ports';
export const SendMessage = (gateway: LlmGateway) => (question: string) => gateway.stream(question);
