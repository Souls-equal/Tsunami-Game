/* Base de comparaison reconstituée à partir des extraits de l’auteur (mise en forme
 * et échappements HTML/Markdown normalisés). Pas un export de la carte ni un F8 à installer. */
TTimers={};{const k=c=>api.broadcastMessage(c,{color:"#ff9d87"}),s=TTimers;let m=1,l=0,f=0,T=0,o=1/0,a;setTickTimeout=(c,i=0)=>{const e=m++,t=l+i;if(s[e]=[c,t,T,0],T?s[T][3]=e:f=e,T=e,t<o&&(o=t),a=!0,!i){try{c()}catch(r){k("TTI: "+r)}clearTickTimeout(e)}return e},clearTickInterval=clearTickTimeout=c=>{const i=s[c];if(i){const e=i[2],t=i[3];e?s[e][3]=t:f=t,t?s[t][2]=e:T=e,delete s[c]}},setTickInterval=(c,i)=>{const e=setTickTimeout(c,i||=1);return s[e][4]=i,e},tick=(c,i)=>{if(i||++l>=o){a=!1;let e=1/0,t=f;for(;t;){const r=s[t];if(r[1]<=l){try{r[0]()}catch(n){k("TT: "+n)}if(r[4]){const n=l+r[4];r[1]=n,n<e&&(e=n)}else clearTickTimeout(t)}else r[1]<e&&(e=r[1]);t=r[3]}o=e,a && tick(1,!0)}}}

// CONFIGURATION DES VAGUES
const GROUND_LAYER = -4;
const WAVE_WIDTH = 19.6;
const WAVE_TYPES = [
    { name: "small",  thickness: 1.5, heightCoef: 1.15, damageCoef: 1.0, size: 1.3, meshOffsetY: -1.45 },
    { name: "medium", thickness: 2, heightCoef: 1.6, damageCoef: 1.5, size: 1.50, meshOffsetY: -1.45 },
    { name: "large",  thickness: 2, heightCoef: 2.1, damageCoef: 2.0, size: 1.95, meshOffsetY: -1.5 },
];
const PUSH_POWER = 75;
const PUSH_HEIGHT = 1.2;
const BASE_DAMAGE = 10;
const HEIGHT_OFFSET = 5;

function spawnMob(playerId = api.getPlayerIds()[0], x, y, z, targetPos, waveTypeIndex) {
    const waveType = WAVE_TYPES[waveTypeIndex];
    const WAVE_MIN_HEIGHT = GROUND_LAYER;
    const WAVE_MAX_HEIGHT = GROUND_LAYER + waveType.heightCoef * 5;
    const DAMAGE = BASE_DAMAGE * waveType.damageCoef;
    let mobId = api.attemptSpawnMob("NPC", x, GROUND_LAYER, z, {
        playSoundOnSpawn: false,
        physicsOpts: { width: 1, height: 1, collidesEntities: false }
    });
    if (!mobId) return "Mob didn't spawn";
    api.setMobAiState(mobId, "walkingToPosition", { pos: targetPos });
    setTickTimeout(() => {
        api.updateEntityNodeMeshAttachment(mobId, "HeadMesh", "BloxdBlock", { blockName: "Light Blue Wave", size: waveType.size, meshOffset: [0, 0, 0] }, [0, HEIGHT_OFFSET + waveType.meshOffsetY, 0], [0, Math.PI, 0]);
    }, 2);
    let dirx = targetPos[0] - x;
    let dirz = targetPos[2] - z;
    let len = Math.sqrt(dirx*dirx + dirz*dirz);
    if (len === 0) return "Direction nulle";
    dirx /= len;
    dirz /= len;
    const perpx = -dirz;
    const perpz = dirx;
    let check = setTickInterval(() => {
        let pos;
        try { pos = api.getPosition(mobId); } catch (e) {
            clearTickInterval(check);
            return;
        }
        if (!pos) { clearTickInterval(check); return; }
        let dx = pos[0] - targetPos[0];
        let dy = pos[1] - targetPos[1];
        let dz = pos[2] - targetPos[2];
        let dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        let dirx = targetPos[0] - x;
        let dirz = targetPos[2] - z;
        let len = Math.sqrt(dirx*dirx + dirz*dirz);
        if (len === 0) return;
        dirx /= len;
        dirz /= len;
        let perpx = -dirz;
        let perpz = dirx;
        let players = api.getPlayerIds();
        for (let p of players) {
            let ppos = api.getPosition(p);
            if (!ppos) continue;
            let rx = ppos[0] - pos[0];
            let ry = ppos[1] - pos[1];
            let rz = ppos[2] - pos[2];
            let forward = rx*dirx + rz*dirz;
            let side = rx*perpx + rz*perpz;
            if (forward > -5 && forward < waveType.thickness &&
                side > -WAVE_WIDTH / 2 && side < WAVE_WIDTH / 2 &&
                ry > -waveType.meshOffsetY && ry < (waveType.heightCoef * 5) - waveType.meshOffsetY) {
                api.applyImpulse(p, dirx * PUSH_POWER, PUSH_HEIGHT, dirz * PUSH_POWER);
                if (api.getHealth(p) !== null) api.applyHealthChange(p, -DAMAGE);
            }
        }
    }, 4);
}

function generateWave(playerId, x, y, z, targetPos) {
    const randomIndex = Math.floor(Math.random() * WAVE_TYPES.length);
    const targetX = targetPos[0], targetY = targetPos[1], targetZ = targetPos[2];
    spawnMob(playerId, x, y, z, [targetX,targetY,targetZ], randomIndex);
    spawnMob(playerId, x+20, y, z, [targetX+20,targetY,targetZ], randomIndex);
}

const userTags = {
    "K4miNoK4mi": { tag: "Owner][Coder", color: "Gold" },
};
function onPlayerChat(id, msg) {
    const username = api.getEntityName(id);
    const isNotCommand = !msg.trim().startsWith("!");
    if (isNotCommand) {
        const entry = userTags[username] || { tag: "Player", color: "Blue" };
        const { tag, color } = entry;
        const styledMessage = [
            { str: `[${tag}] `, style: { color } },
            { str: username, style: { color: "#dff8ff" } },
            { str: `: ${msg}`, style: { color: "#dff8ff" } },
        ];
        api.broadcastMessage(styledMessage);
        return false;
    }
}

const arrows = [
    { id: "end", pos: [8, 1, 300], label: "The end", color: "#1D4ED8" }
];
function showPoint(playerId) {
    for (const a of arrows) api.setDirectionArrow(playerId, a.id, a.pos, a.label, true, { color: a.color });
}

function spawnNPC(playerId = api.getPlayerIds()[0], pos, type) {
    const [x, y, z] = pos;
    let mobId = api.attemptSpawnMob("NPC", x, y, z, {
        variation: "default",
        playSoundOnSpawn: false,
        physicsOpts: { width: 1, height: 1, collidesEntities: false }
    });
    if (!mobId) return "Mob didn't spawn";
    api.setMobAiState(mobId, "disabled", null);
    setTickTimeout(() => {
        if (type === 1) {
            api.updateEntityNodeMeshAttachment(mobId, "LegLeftMesh", "BloxdBlock", {blockName:"Grass Slab", size:.92, meshOffset:[0,0,0]}, [-0.125,1.3,0], [0,0,0]);
            api.updateEntityNodeMeshAttachment(mobId, "TorsoNode", "BloxdBlock", {blockName:"Dirt", size:.85, meshOffset:[0,0,0]}, [0,1,0], [0,0,0]);
        }
        if (type === 2) {
            api.updateEntityNodeMeshAttachment(mobId, "TorsoNode", "BloxdBlock", {blockName:"Jack o'Lantern", size:.85, meshOffset:[0,0,0]}, [0,1,0], [0,Math.PI,0]);
        }
    }, 2);
    setTickInterval(() => {
        if (api.checkValid(mobId)) api.setPosition(mobId, x, y, z);
    }, 15);
}
