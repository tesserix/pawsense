/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  async app(input) {
    const { execFileSync } = await import("node:child_process");
    const { guard } = await import("./target.mjs");
    const account = execFileSync("aws", ["sts", "get-caller-identity", "--query", "Account", "--output", "text"], { encoding: "utf8" }).trim();
    guard(input.stage, account, process.env);
    return {
      name: "pawsense", home: "aws", removal: "retain", protect: true,
      providers: { aws: { version: "7.20.0", region: "ap-south-1", allowedAccountIds: [account] } },
    };
  },
  async run() {
    const { target } = await import("./target.mjs");
    const { accountId } = await aws.getCallerIdentity({});
    const cfg = target($app.stage, accountId, process.env);
    const name = "pawsense-production";
    const [a, b] = await Promise.all(cfg.subnets.map((id: string) => aws.ec2.getSubnet({ id })));
    const group = await aws.ec2.getSecurityGroup({ id: cfg.group });
    const lb = await aws.lb.getTargetGroup({ name: name + "-api" });
    if (a.availabilityZone === b.availabilityZone || lb.targetType !== "ip" ||
        lb.healthCheck?.path !== "/health" || lb.healthCheck?.matcher !== "204" ||
        [a, b].some(s => s.mapPublicIpOnLaunch || s.tags.Product !== "pawsense" || s.tags.Tier !== "app") ||
        [a, b, group, lb].some(r => r.vpcId !== cfg.vpc || r.tags.Product !== "pawsense")) {
      throw Error("Unexpected network or target group");
    }
    const role = (kind: string) => "arn:aws:iam::" + accountId + ":role/" + name + "-" + kind;
    const task = new aws.ecs.TaskDefinition("ApiTask", {
      family: name + "-api", cpu: "512", memory: "1024", networkMode: "awsvpc",
      requiresCompatibilities: ["FARGATE"], executionRoleArn: role("execution"),
      taskRoleArn: role("runtime"), skipDestroy: true,
      containerDefinitions: JSON.stringify([{
        name: "api", image: cfg.image, essential: true, readonlyRootFilesystem: true,
        portMappings: [{ containerPort: 8080 }],
        environment: Object.entries(cfg.environment).map(([name, value]) => ({ name, value })),
        logConfiguration: { logDriver: "awslogs", options: {
          "awslogs-group": "/ecs/" + name, "awslogs-region": "ap-south-1", "awslogs-stream-prefix": "api",
        } },
      }]), tags: { Product: "pawsense" },
    });
    new aws.ecs.Service("ApiService", {
      name: name + "-api", cluster: "arn:aws:ecs:ap-south-1:" + accountId + ":cluster/" + name,
      taskDefinition: task.arn, desiredCount: 2, launchType: "FARGATE",
      networkConfiguration: { assignPublicIp: false, securityGroups: [group.id], subnets: cfg.subnets },
      loadBalancers: [{ targetGroupArn: lb.arn, containerName: "api", containerPort: 8080 }],
      waitForSteadyState: true, healthCheckGracePeriodSeconds: 60,
      deploymentMinimumHealthyPercent: 100, deploymentMaximumPercent: 200,
      deploymentCircuitBreaker: { enable: true, rollback: false },
      tags: { Product: "pawsense" },
    }, { protect: true });
  },
});
