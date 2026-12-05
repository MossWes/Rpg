#!/usr/bin/env bash
# Lecture seule : montre ce qu'il faut pour brancher le narrateur (réseau, Ollama, Traefik). N'affiche aucune variable d'environnement.
echo "== Réseaux Docker";            docker network ls --format '{{.Name}}' | grep -v -E '^(bridge|host|none)$'
echo "== Conteneurs";                docker ps --format '{{.Names}}  |  {{.Image}}  |  {{.Networks}}'
OLL=$(docker ps --format '{{.Names}}' | grep -i ollama | head -1)
echo "== Ollama : $OLL";             docker inspect "$OLL" --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} alias={{$v.Aliases}} {{end}}' 2>/dev/null
echo "== Modèles installés";         docker exec "$OLL" ollama list 2>/dev/null | awk '{print $1}'
TRF=$(docker ps --format '{{.Names}}' | grep -i traefik | head -1)
echo "== Traefik : $TRF (options)";  docker inspect "$TRF" --format '{{range .Args}}{{println .}}{{end}}' 2>/dev/null | grep -E 'entrypoints|certificatesresolvers\.[^.]+\.acme\.(httpchallenge|tlschallenge)|providers' | grep -v -i email
echo "== Règles Traefik existantes"
for c in $(docker ps --format '{{.Names}}'); do
  docker inspect "$c" --format '{{range $k, $v := .Config.Labels}}{{$k}}={{$v}}{{println}}{{end}}' | grep -E 'routers\.[^.]+\.(rule|entrypoints|tls\.certresolver)=' | sed "s/^/$c : /"
done
echo "== Le nom de domaine prévu répond-il vers ce VPS ?"
getent hosts narrateur.srv1736312.hstgr.cloud || echo "narrateur.srv1736312.hstgr.cloud : pas de réponse DNS"
