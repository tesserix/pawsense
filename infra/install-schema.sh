#!/usr/bin/env bash
set -euo pipefail
name=pawsense-production
test "$(aws sts get-caller-identity --query Account --output text)" = "$PRODUCTION_ACCOUNT"
[[ "$DB_HOST" =~ ^pawsense-production\.[a-z0-9]+\.ap-south-1\.rds\.amazonaws\.com$ ]]
role="arn:aws:iam::$PRODUCTION_ACCOUNT:role/$name"
container=$(jq -cn --arg host "$DB_HOST" --arg image "$MIGRATION_IMAGE" '[
  {name:"schema",image:$image,essential:true,readonlyRootFilesystem:true,
   entryPoint:["python","-B","/migrate.py"],environment:[{name:"DB_HOST",value:$host}],
   logConfiguration:{logDriver:"awslogs",options:{"awslogs-group":"/ecs/pawsense-production",
    "awslogs-region":"ap-south-1","awslogs-stream-prefix":"schema"}}}]')
definition=$(aws ecs register-task-definition --family "$name-migrate" --network-mode awsvpc \
  --requires-compatibilities FARGATE --cpu 512 --memory 1024 --execution-role-arn "$role-execution" \
  --task-role-arn "$role-migration" --container-definitions "$container" --query taskDefinition.taskDefinitionArn --output text)
task=$(aws ecs run-task --cluster "$name" --launch-type FARGATE --task-definition "$definition" \
  --network-configuration "awsvpcConfiguration={subnets=[$APP_SUBNETS],securityGroups=[$API_GROUP],assignPublicIp=DISABLED}" \
  --query 'tasks[0].taskArn' --output text)
test "$task" != None
aws ecs wait tasks-stopped --cluster "$name" --tasks "$task"
aws ecs describe-tasks --cluster "$name" --tasks "$task" --query 'tasks[0].containers[0].exitCode' --output text | grep -x 0
