/** SOS: o psicólogo pode prolongar o atendimento (banco: sos_extend_time). */

/** Quanto o psicólogo pode prolongar o SOS (uma vez, nos últimos 5 minutos). */
export const SOS_EXTENSION_SECONDS = 5 * 60;

export const SOS_EXTENSION_NOTICE =
  'O tempo a mais não será pago ao psicólogo e nem descontado do paciente.';

/**
 * O botão aparece só para o psicólogo, nos últimos 5 minutos do tempo normal
 * do SOS, e só se ainda não foi prolongado.
 */
export const canOfferSosExtension = (opts: {
  isSos: boolean;
  isPsychologist: boolean;
  extended: boolean;
  timeLeft: number | null;
}) =>
  opts.isSos &&
  opts.isPsychologist &&
  !opts.extended &&
  opts.timeLeft !== null &&
  opts.timeLeft > 0 &&
  opts.timeLeft <= SOS_EXTENSION_SECONDS;
