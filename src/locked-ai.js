// ===== Locked → Ask: one JSON answer from the free AI in your browser =====
// It runs on your computer (Opera One's Web AI, Chrome's Prompt API): no account, no key, nothing sent anywhere.
// null if there's no AI, or the answer wasn't usable.
async function aiJSON(prompt, schema, o){
  if(AI.state!=="ready") return null;
  const signal = (o||{}).signal, s = await LanguageModel.create({...LM_OPTS, signal}); let t = "";
  try{ t = await s.prompt(prompt, {responseConstraint:schema, signal}); }finally{ s.destroy && s.destroy(); }
  const m = t.replace(/^\s*```(?:json)?|```\s*$/g, "").match(/\{[^]*\}/); try{ return {j:JSON.parse(m[0])}; }catch(e){ return null; }
}
const anyAI = ()=> AI.state==="ready";
