import Bos from "@/models/bos.model";
import BosState from "@/models/bos-state.model";

/** Delete every BOS and the detection state, so detection starts over. */
export default async function resetBos() {
  // The state goes first: without it, the next update deletes what is left.
  await BosState.deleteMany({});
  const { deletedCount } = await Bos.deleteMany({});

  return deletedCount ?? 0;
}
