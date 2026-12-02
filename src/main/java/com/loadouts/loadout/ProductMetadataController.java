package com.loadouts.loadout;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import static com.loadouts.auth.AuthController.actor;
import com.loadouts.loadout.NotLoggedInException;

@RestController
@RequestMapping("/api/product-metadata")
public class ProductMetadataController {
  private final ProductMetadataService metadata;
  public ProductMetadataController(ProductMetadataService metadata) {
    this.metadata=metadata;
  }
  public record Request(String url) {}
  @PostMapping
  public ProductMetadataService.Preview retrieve(@RequestBody Request body, HttpServletRequest request) {
    if(actor(request)==null)throw new NotLoggedInException();
    return metadata.retrieve(body==null?null:body.url());
  }
}
