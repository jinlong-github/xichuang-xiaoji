import COS from "cos-nodejs-sdk-v5";

export function bucket(headers, config = process.env) {
  const { COS_BUCKET: Bucket, COS_REGION: Region } = config;
  const SecretId = headers.get("x-scf-secret-id");
  const SecretKey = headers.get("x-scf-secret-key");
  const SecurityToken = headers.get("x-scf-session-token");
  const client = () => {
    if (!Bucket || !Region || !SecretId || !SecretKey || !SecurityToken) {
      throw new Error("缺少 COS 存储桶或云函数运行角色");
    }
    return new COS({ SecretId, SecretKey, SecurityToken, Protocol: "https:" });
  };
  return {
    put(Key, bytes, options) {
      return client().putObject({ Bucket, Region, Key, Body: Buffer.from(bytes),
        ContentType: options.httpMetadata.contentType });
    },
    async get(Key) {
      try {
        const object = await client().getObject({ Bucket, Region, Key });
        return { body: object.Body };
      } catch (error) {
        if (error.statusCode === 404) return null;
        throw error;
      }
    },
    delete(Key) { return client().deleteObject({ Bucket, Region, Key }); }
  };
}
