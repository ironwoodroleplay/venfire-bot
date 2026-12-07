import { Events } from 'discord.js';

export function createMemberRoster(client, guildId) {
 const refreshInterval = 30 * 60 * 1000;
 let members;
 let changes;
 let refresh;
 let refreshAfter = 0;

 function record(member, joined) {
  if (member.guild.id !== guildId) return;
  const human = joined ? !member.user.bot : undefined;
  if (changes) changes.set(member.id, human);
  if (joined) members?.set(member.id, human);
  else members?.delete(member.id);
 }

 client.on(Events.GuildMemberAdd, member => record(member, true));
 client.on(Events.GuildMemberRemove, member => record(member, false));
 client.on(Events.GuildAvailable, guild => {
  if (guild.id === guildId) refreshAfter = 0;
 });
 client.on(Events.ShardResume, () => { refreshAfter = 0; });

 async function load(guild) {
  const snapshot = new Map();
  changes = new Map();
  try {
   let after;
   while (true) {
    const page = await guild.members.list({ after, limit: 1000 });
    for (const member of page.values()) snapshot.set(member.id, !member.user.bot);
    if (page.size < 1000) break;
    after = [...page.keys()].reduce((highest, id) => BigInt(id) > BigInt(highest) ? id : highest, '0');
   }
   for (const [id, human] of changes) {
    if (human === undefined) snapshot.delete(id);
    else snapshot.set(id, human);
   }
   members = snapshot;
   refreshAfter = Date.now() + refreshInterval;
  } catch (error) {
   refreshAfter = Date.now() + 60000;
   throw error;
  } finally {
   changes = undefined;
  }
 }

 return async function getRoster(guild, fresh = false) {
  if (!guild.available) return undefined;
  if (!refresh && (fresh || Date.now() >= refreshAfter)) {
   refresh = load(guild).finally(() => { refresh = undefined; });
  }
  try {
   await refresh;
  } catch (error) {
   if (fresh) throw error;
   console.error('[Member roster] Refresh failed', error);
  }
  return members;
 };
}
