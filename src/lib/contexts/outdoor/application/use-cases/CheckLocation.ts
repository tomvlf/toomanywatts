import type { LocationGateway } from '../../domain/ports';
export const CheckLocation = (gateway: LocationGateway) => () => gateway.locate();
