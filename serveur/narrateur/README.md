# Le narrateur de Sk'AI_Land sur le VPS

Un petit serveur (Node, Docker) qui fait raconter un modèle **Ollama du VPS** quand on joue.
Le jeu (l'artifact) l'appelle comme un **connecteur MCP** de l'hôte de la table : dans « À propos », choisir
« Le narrateur : Mon VPS ». S'il ne répond pas, Claude Opus prend le relais et une note le dit.

- Un seul outil, `narrer({ prompt, json })` : envoie le prompt du jeu à `MODELE` (défaut `kimi-k3:cloud`) et renvoie sa réponse.
- Pas de clé dans ce serveur : il parle à l'Ollama du VPS par le réseau Docker d'Hermès.
- L'adresse du connecteur contient un secret : `https://<DOMAINE>/mcp/<SECRET>`. Sans le bon secret : 404.
- 40 appels par minute au plus (`PAR_MINUTE`). `GET /sante` répond `{"ok":true}`.
- Tests sans VPS : `npm install && node test.js` (faux Ollama, vrai client MCP).

## Installer sur le VPS (Terminal du navigateur de Hostinger)
1. Clé de lecture du dépôt (une seule fois) :
   `ssh-keygen -t ed25519 -f ~/.ssh/rpg -N "" -C vps-rpg && cat ~/.ssh/rpg.pub`
   puis GitHub → `MossWes/Rpg` → Settings → Deploy keys → Add deploy key (lecture seule).
2. Le code : `cd /docker && GIT_SSH_COMMAND="ssh -i ~/.ssh/rpg -o StrictHostKeyChecking=accept-new" git clone git@github.com:MossWes/Rpg.git skailand && git -C skailand config core.sshCommand "ssh -i ~/.ssh/rpg"`
3. Le diagnostic (lecture seule) : `cd /docker/skailand/serveur/narrateur && bash diagnostic.sh`
   → il donne le réseau Docker d'Hermès, le nom de l'Ollama, les modèles, les réglages de Traefik.
4. Le réglage : `cp .env.exemple .env`, puis remplir `.env` avec le diagnostic ; le secret :
   `sed -i "s/^SECRET=.*/SECRET=$(openssl rand -hex 24)/" .env`
5. Démarrer : `docker compose up -d --build`, puis `curl -s https://<DOMAINE>/sante` doit répondre `{"ok":true}`.
6. Dans claude.ai : Paramètres → Connecteurs → Ajouter un connecteur personnalisé. Nom : **Skailand narrateur**
   (exactement), adresse : `https://<DOMAINE>/mcp/<SECRET>` (`grep SECRET .env` pour le lire).
7. Dans le jeu : « À propos » → « Le narrateur » → **Mon VPS**.

Mettre à jour : `cd /docker/skailand && git pull && cd serveur/narrateur && docker compose up -d --build`.
Changer de modèle : `MODELE=` dans `.env` (un modèle de `ollama list`), puis `docker compose up -d`.
